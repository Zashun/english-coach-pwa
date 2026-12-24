import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  Keyboard,
  Languages,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Square,
  Target,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  ChatMessage,
  PracticeMode,
  ProgressStats,
  Scenario,
  UsageSummary,
  VoiceStatus,
} from '../types';
import {
  getPhraseHelp,
  sendConversationTurn,
  type PhraseHelpResult,
} from '../services/gemini';
import { getTranslationXpCost } from '../services/progress';
import { isProxyConfigured } from '../services/proxy';
import { SpeechRecorder } from '../services/stt';
import { translateEnToDe } from '../services/translate';
import {
  buildSpeakOptions,
  primeAudioPlayback,
  speakText,
  stopSpeaking,
} from '../services/tts';
import { SpotlightTour, type TourStep } from './SpotlightTour';

const CHAT_TOUR_STEPS: TourStep[] = [
  {
    target: 'chat-missions',
    title: 'Kleine Gesprächsziele',
    body: 'Hier siehst du 3 Ideen, was du im Gespräch ansprechen kannst. Die App erkennt automatisch, wenn du ein Ziel einbaust, hakt es ab und gibt dir Bonus-XP!',
  },
  {
    target: 'chat-help',
    title: '„Wie sage ich…?“',
    body: 'Fällt dir mitten im Satz ein englisches Wort nicht ein? Tippe aufs Fragezeichen und du bekommst sofort 2 natürliche Vorschläge.',
  },
  {
    target: 'chat-mode',
    title: 'Schreiben & Transkript',
    body: 'Hier wechselst du jederzeit zwischen Sprechen und Schreiben oder blendest den Text ein – dort kannst du auch einzelne Sätze auf Deutsch übersetzen.',
  },
  {
    target: 'chat-feedback',
    title: 'Sprechen & Feedback holen',
    body: 'Tippe unten aufs große Mikrofon zum Sprechen (und nochmal zum Stoppen). Wenn du fertig bist, tippe hier auf „Feedback“ für deine deutsche Auswertung!',
  },
];

interface ChatViewProps {
  scenario: Scenario;
  messages: ChatMessage[];
  settings: AppSettings;
  practiceMode: PracticeMode;
  usage: UsageSummary;
  progress: ProgressStats;
  showTour?: boolean;
  onCompleteTour?: () => void;
  onSpendTranslationXp: (cost: number) => number;
  onChangePracticeMode: (mode: PracticeMode) => void;
  onDurationTick: (deltaSeconds: number) => void;
  onMessagesChange: (messages: ChatMessage[]) => void;
  onRequestFeedback: () => void;
  onBack: () => void;
  onOpenSettings: () => void;
}

const STATUS_META: Record<VoiceStatus, { label: string; hint: string }> = {
  idle: {
    label: 'Bereit',
    hint: 'Tippe auf das Mikrofon, um zu antworten.',
  },
  listening: {
    label: 'Hört zu...',
    hint: 'Sprich einfach auf Englisch. Tippe erneut zum Stoppen.',
  },
  transcribing: {
    label: 'Versteht...',
    hint: 'Deine Sprache wird gerade umgewandelt.',
  },
  thinking: {
    label: 'Denkt nach...',
    hint: 'Dein Gesprächspartner überlegt sich eine Antwort.',
  },
  'loading-audio': {
    label: 'Stimme lädt...',
    hint: 'Die natürliche KI-Stimme wird kurz vorbereitet.',
  },
  speaking: {
    label: 'Spricht...',
    hint: 'Hör einfach zu – oder tippe aufs Mikrofon zum Unterbrechen.',
  },
};

export function ChatView({
  scenario,
  messages,
  settings,
  practiceMode,
  usage,
  progress,
  showTour = false,
  onCompleteTour,
  onSpendTranslationXp,
  onChangePracticeMode,
  onDurationTick,
  onMessagesChange,
  onRequestFeedback,
  onBack,
  onOpenSettings,
}: ChatViewProps) {
  const isTextMode = practiceMode === 'text';

  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [showTranscript, setShowTranscript] = useState<boolean>(
    isTextMode || settings.showTranscriptByDefault,
  );
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [needsSettings, setNeedsSettings] = useState(false);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [visibleTranslations, setVisibleTranslations] = useState<
    Record<string, boolean>
  >({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [pendingTranslateMsg, setPendingTranslateMsg] =
    useState<ChatMessage | null>(null);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [checkedMissions, setCheckedMissions] = useState<Record<number, boolean>>(
    {},
  );
  const [missionFlashActive, setMissionFlashActive] = useState(false);
  const [recentMissionAlert, setRecentMissionAlert] = useState<{
    indices: number[];
    labels: string[];
  } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpQuery, setHelpQuery] = useState('');
  const [helpLoading, setHelpLoading] = useState(false);
  const [helpResult, setHelpResult] = useState<PhraseHelpResult | null>(null);
  const [helpError, setHelpError] = useState<string | null>(null);

  const recorderRef = useRef<SpeechRecorder | null>(null);
  const stopTtsRef = useRef<(() => void) | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const missionFlashTimerRef = useRef<number | null>(null);
  const missionAlertTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const checkedMissionsRef = useRef<Record<number, boolean>>(checkedMissions);
  const hasAutoPlayedRef = useRef(false);
  const mountedRef = useRef(true);
  const onDurationTickRef = useRef(onDurationTick);

  messagesRef.current = messages;
  checkedMissionsRef.current = checkedMissions;
  onDurationTickRef.current = onDurationTick;

  const userMessageCount = messages.filter((m) => m.role === 'user').length;
  const lastAssistantMessage = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant');

  const showNotice = useCallback((msg: string) => {
    if (!mountedRef.current) return;
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setNotice(null);
      }
      noticeTimerRef.current = null;
    }, 8000);
  }, []);

  const playVoice = useCallback(
    (text: string) => {
      stopTtsRef.current?.();
      stopTtsRef.current = speakText(
        text,
        buildSpeakOptions(settings, {
          onLoading: () => {
            if (mountedRef.current) setStatus('loading-audio');
          },
          onStart: () => {
            if (mountedRef.current) setStatus('speaking');
          },
          onEnd: () => {
            if (mountedRef.current) {
              setStatus((prev) =>
                prev === 'speaking' || prev === 'loading-audio' ? 'idle' : prev,
              );
            }
          },
          onNotice: showNotice,
          onError: (msg) => {
            if (mountedRef.current) {
              setError(msg);
              setNeedsSettings(false);
            }
          },
        }),
      );
    },
    [settings, showNotice],
  );

  // Track active practice seconds every 5s while tab is visible
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        onDurationTickRef.current(5);
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  // Ensure transcript is visible whenever switching into text mode
  useEffect(() => {
    if (isTextMode) {
      setShowTranscript(true);
      recorderRef.current?.cancel();
      stopTtsRef.current?.();
      stopSpeaking();
      setStatus((prev) =>
        prev === 'listening' || prev === 'speaking' || prev === 'loading-audio'
          ? 'idle'
          : prev,
      );
    }
  }, [isTextMode]);

  // Auto-speak opening greeting once when entering a fresh voice chat
  useEffect(() => {
    mountedRef.current = true;
    recorderRef.current = new SpeechRecorder();

    if (
      !showTour &&
      !isTextMode &&
      !hasAutoPlayedRef.current &&
      settings.autoSpeak &&
      messages.length === 1 &&
      messages[0].role === 'assistant'
    ) {
      hasAutoPlayedRef.current = true;
      playVoice(messages[0].text);
    }

    return () => {
      mountedRef.current = false;
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      if (missionFlashTimerRef.current !== null) {
        window.clearTimeout(missionFlashTimerRef.current);
      }
      if (missionAlertTimerRef.current !== null) {
        window.clearTimeout(missionAlertTimerRef.current);
      }
      recorderRef.current?.cancel();
      stopTtsRef.current?.();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (showTranscript || isTextMode) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, interimText, showTranscript, isTextMode]);

  const submitUserText = useCallback(
    async (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned) return;

      if (!settings.geminiApiKey.trim() && !isProxyConfigured()) {
        setError(
          'Bitte trage zuerst deinen kostenlosen Gemini-API-Key in den Einstellungen ein.',
        );
        setNeedsSettings(true);
        setStatus('idle');
        return;
      }

      setError(null);
      setNeedsSettings(false);
      setInterimText('');

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: cleaned,
        timestamp: Date.now(),
      };
      const updated = [...messagesRef.current, userMsg];
      onMessagesChange(updated);
      setStatus('thinking');

      try {
        const alreadyDoneIndices = Object.entries(checkedMissionsRef.current)
          .filter(([, done]) => done)
          .map(([idx]) => Number(idx));

        const { replyText, completedMissionIndices } = await sendConversationTurn({
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          scenario,
          messages: updated,
          completedMissionIndices: alreadyDoneIndices,
        });

        if (!mountedRef.current) return;

        const newlyCompleted = completedMissionIndices.filter(
          (idx) => !checkedMissionsRef.current[idx],
        );
        if (newlyCompleted.length > 0) {
          setCheckedMissions((prev) => {
            const next = { ...prev };
            for (const idx of newlyCompleted) {
              next[idx] = true;
            }
            return next;
          });

          const labels = newlyCompleted
            .map((idx) => scenario.missions?.[idx])
            .filter((t): t is string => Boolean(t));

          if (missionFlashTimerRef.current !== null) {
            window.clearTimeout(missionFlashTimerRef.current);
          }
          if (missionAlertTimerRef.current !== null) {
            window.clearTimeout(missionAlertTimerRef.current);
          }

          setMissionFlashActive(false);
          window.requestAnimationFrame(() => {
            if (!mountedRef.current) return;
            setMissionFlashActive(true);
            missionFlashTimerRef.current = window.setTimeout(() => {
              if (mountedRef.current) setMissionFlashActive(false);
              missionFlashTimerRef.current = null;
            }, 1550);
          });

          setRecentMissionAlert({ indices: newlyCompleted, labels });
          missionAlertTimerRef.current = window.setTimeout(() => {
            if (mountedRef.current) setRecentMissionAlert(null);
            missionAlertTimerRef.current = null;
          }, 4800);
        }

        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: Date.now(),
        };
        onMessagesChange([...updated, assistantMsg]);

        if (!isTextMode && settings.autoSpeak) {
          playVoice(replyText);
        } else {
          setStatus('idle');
        }
      } catch (err) {
        if (!mountedRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Antwort konnte nicht geladen werden.';
        setError(msg);
        setNeedsSettings(msg.toLowerCase().includes('einstellungen'));
        setStatus('idle');
      }
    },
    [
      isTextMode,
      onMessagesChange,
      playVoice,
      scenario,
      settings.autoSpeak,
      settings.geminiApiKey,
      settings.geminiModel,
    ],
  );

  const handleToggleRecording = async () => {
    primeAudioPlayback();

    const recorder = recorderRef.current;
    if (!recorder) return;

    if (status === 'transcribing' || status === 'thinking') {
      return;
    }

    if (status === 'listening') {
      setStatus('transcribing');
      try {
        const transcript = await recorder.stop();
        if (!mountedRef.current) return;
        await submitUserText(transcript);
      } catch (err) {
        if (!mountedRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Aufnahme konnte nicht verarbeitet werden.';
        setError(msg);
        setNeedsSettings(msg.toLowerCase().includes('einstellungen'));
        setInterimText('');
        setStatus('idle');
      }
      return;
    }

    stopTtsRef.current?.();
    stopSpeaking();
    setError(null);
    setNeedsSettings(false);
    setInterimText('');

    try {
      await recorder.start({
        groqApiKey: settings.groqApiKey,
        accent: settings.preferredAccent,
        onInterim: (text) => {
          if (mountedRef.current) setInterimText(text);
        },
      });
      if (mountedRef.current) {
        setStatus('listening');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Mikrofon konnte nicht gestartet werden.';
      setError(msg);
      setNeedsSettings(msg.toLowerCase().includes('einstellungen'));
      setStatus('idle');
    }
  };

  const handleSendDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = draftText.trim();
    if (!text || status === 'thinking' || status === 'transcribing') return;
    if (!isTextMode) {
      primeAudioPlayback();
      stopTtsRef.current?.();
      stopSpeaking();
    }
    setDraftText('');
    await submitUserText(text);
  };

  const handleReplay = (text: string) => {
    primeAudioPlayback();
    playVoice(text);
  };

  const handleToggleTranslate = (msg: ChatMessage) => {
    if (translations[msg.id]) {
      setVisibleTranslations((prev) => ({
        ...prev,
        [msg.id]: !prev[msg.id],
      }));
      return;
    }
    setPendingTranslateMsg(msg);
  };

  const handleConfirmTranslate = async () => {
    const msg = pendingTranslateMsg;
    if (!msg) return;
    setPendingTranslateMsg(null);

    const cost = getTranslationXpCost(msg.text);
    const deducted = onSpendTranslationXp(cost);

    setTranslatingId(msg.id);
    try {
      const translated = await translateEnToDe(msg.text, {
        apiKey: settings.geminiApiKey,
        model: 'gemini-2.5-flash-lite',
      });
      if (!mountedRef.current) return;
      setTranslations((prev) => ({ ...prev, [msg.id]: translated }));
      setVisibleTranslations((prev) => ({ ...prev, [msg.id]: true }));
      if (deducted > 0) {
        showNotice(`Übersetzt (−${deducted} XP). Dein Level bleibt sicher erhalten.`);
      }
    } catch {
      if (mountedRef.current) {
        showNotice('Übersetzung konnte gerade nicht geladen werden.');
      }
    } finally {
      if (mountedRef.current) {
        setTranslatingId((prev) => (prev === msg.id ? null : prev));
      }
    }
  };

  const handleRequestPhraseHelp = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = helpQuery.trim();
    if (!q || helpLoading) return;
    setHelpError(null);
    setHelpLoading(true);
    try {
      const result = await getPhraseHelp({
        apiKey: settings.geminiApiKey,
        model: 'gemini-2.5-flash-lite',
        germanQuery: q,
        scenario,
      });
      if (!mountedRef.current) return;
      const deducted = onSpendTranslationXp(5);
      setHelpResult(result);
      if (deducted > 0) {
        showNotice(`Formulierungshilfe genutzt (−${deducted} XP).`);
      }
    } catch (err) {
      if (mountedRef.current) {
        setHelpError(
          err instanceof Error
            ? err.message
            : 'Hilfe konnte gerade nicht geladen werden.',
        );
      }
    } finally {
      if (mountedRef.current) setHelpLoading(false);
    }
  };

  const handleStopSpeaking = () => {
    stopTtsRef.current?.();
    stopSpeaking();
    setStatus('idle');
  };

  const handleBack = () => {
    recorderRef.current?.cancel();
    stopTtsRef.current?.();
    stopSpeaking();
    onBack();
  };

  const handleFinish = () => {
    recorderRef.current?.cancel();
    stopTtsRef.current?.();
    stopSpeaking();
    onRequestFeedback();
  };

  const statusInfo = STATUS_META[status];
  const isBusy = status === 'transcribing' || status === 'thinking';
  const isSpeakingOrLoading =
    status === 'speaking' || status === 'loading-audio';

  const voiceBadgeText =
    settings.ttsProvider === 'browser'
      ? 'Browser'
      : `~${usage.totalRemainingAiMin} Min.`;

  return (
    <div className="mx-auto flex h-dvh w-full max-w-2xl flex-col bg-surface">
      {/* Top Bar */}
      <header className="pt-safe sticky top-0 z-10 flex items-center justify-between gap-1.5 border-b border-line bg-card/95 px-2.5 py-2.5 backdrop-blur">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Zurück zur Szenario-Auswahl"
          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-ink transition hover:bg-subtle active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold text-ink sm:text-base">
            {scenario.title}
          </h1>
          <p className="truncate text-[11px] text-ink-muted">
            {isTextMode ? 'Schreib-Modus · 0 Limit' : `Sprach-Modus · ${usage.activeProviderLabel}`}
          </p>
        </div>

        {/* "Wie sage ich...?" phrase helper button */}
        <button
          type="button"
          data-tour="chat-help"
          onClick={() => {
            setHelpOpen(true);
            setHelpError(null);
          }}
          aria-label="Wie sage ich das auf Englisch?"
          title="Wie sage ich…?"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-subtle text-ink transition hover:bg-line/70 active:scale-95"
        >
          <HelpCircle className="h-4 w-4 text-brand" aria-hidden="true" />
        </button>

        {/* Seamless Voice / Text mode switch */}
        <button
          type="button"
          data-tour="chat-mode"
          onClick={() => onChangePracticeMode(isTextMode ? 'voice' : 'text')}
          aria-label={
            isTextMode
              ? 'Zu Sprach-Modus wechseln'
              : 'Zu Schreib-Modus wechseln'
          }
          title={
            isTextMode
              ? 'Zu Sprach-Modus wechseln'
              : 'Zu Schreib-Modus wechseln'
          }
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-subtle text-ink transition hover:bg-line/70 active:scale-95"
        >
          {isTextMode ? (
            <Mic className="h-4 w-4 text-brand" aria-hidden="true" />
          ) : (
            <Keyboard className="h-4 w-4 text-brand" aria-hidden="true" />
          )}
        </button>

        {!isTextMode && (
          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            aria-pressed={showTranscript}
            aria-label={
              showTranscript ? 'Transkript ausblenden' : 'Transkript anzeigen'
            }
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition active:scale-95 ${
              showTranscript
                ? 'bg-brand-soft text-brand'
                : 'bg-subtle text-ink hover:bg-line/60'
            }`}
          >
            {showTranscript ? (
              <Eye className="h-4 w-4" aria-hidden="true" />
            ) : (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}

        <button
          type="button"
          data-tour="chat-feedback"
          onClick={handleFinish}
          disabled={userMessageCount === 0 || isBusy}
          className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-brand px-3 text-xs font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Feedback</span>
        </button>
      </header>

      {/* Collapsible Scenario Missions Strip (auto-detected by AI) */}
      {scenario.missions && scenario.missions.length > 0 && (() => {
        const completedCount = Object.values(checkedMissions).filter(Boolean).length;
        const totalMissions = scenario.missions.length;
        const allMissionsDone = completedCount >= totalMissions;

        return (
          <div
            data-tour="chat-missions"
            className={`border-b px-4 py-2 transition-colors ${
              missionFlashActive
                ? 'animate-mission-flash border-success/60'
                : allMissionsDone
                  ? 'border-success/30 bg-success-soft/35'
                  : 'border-line bg-card/70'
            }`}
          >
            <button
              type="button"
              onClick={() => setMissionsOpen((v) => !v)}
              aria-expanded={missionsOpen}
              className="flex w-full items-center justify-between gap-2 text-xs font-semibold text-ink"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Target
                  className={`h-3.5 w-3.5 shrink-0 ${
                    allMissionsDone || missionFlashActive
                      ? 'text-success'
                      : 'text-brand'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">
                  Gesprächsziele ({completedCount}/{totalMissions})
                </span>
                {recentMissionAlert ? (
                  <span className="animate-pop-in inline-flex shrink-0 items-center gap-1 rounded-full bg-success px-2 py-0.5 text-[10px] font-bold text-white">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {allMissionsDone
                        ? 'Alle erreicht!'
                        : recentMissionAlert.indices.length > 1
                          ? `${recentMissionAlert.indices.length} Ziele erreicht!`
                          : 'Ziel erreicht!'}
                    </span>
                  </span>
                ) : (
                  <span className="hidden text-[11px] font-normal text-ink-muted sm:inline">
                    · Bonus-XP möglich
                  </span>
                )}
              </span>
              {missionsOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              )}
            </button>

            {recentMissionAlert && !missionsOpen && recentMissionAlert.labels.length > 0 && (
              <div
                role="status"
                aria-live="polite"
                className="animate-pop-in mt-1.5 flex items-center gap-1.5 rounded-xl bg-success-soft/80 px-2.5 py-1 text-[11px] font-medium text-success"
              >
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Automatisch abgehakt: {recentMissionAlert.labels.join(' · ')}
                </span>
              </div>
            )}

            {missionsOpen && (
              <div className="mt-2 pb-1">
                <ul className="flex flex-col gap-1.5">
                  {scenario.missions.map((mission, idx) => {
                    const checked = Boolean(checkedMissions[idx]);
                    const isFresh =
                      recentMissionAlert?.indices.includes(idx) ?? false;
                    return (
                      <li
                        key={idx}
                        className={`flex items-start gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition-colors ${
                          isFresh ? 'bg-success-soft/75' : ''
                        }`}
                      >
                        <span
                          aria-label={checked ? 'Ziel erreicht' : 'Noch offen'}
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                            checked
                              ? 'border-success bg-success text-white'
                              : 'border-line bg-surface'
                          } ${isFresh ? 'animate-pop-in' : ''}`}
                        >
                          {checked && (
                            <Check className="h-3 w-3" aria-hidden="true" />
                          )}
                        </span>
                        <span
                          className={
                            checked
                              ? 'font-medium text-ink-muted line-through'
                              : 'text-ink'
                          }
                        >
                          {mission}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 px-1.5 text-[11px] text-ink-muted">
                  Wird automatisch abgehakt, sobald du ein Ziel im Gespräch einbaust.
                </p>
              </div>
            )}
          </div>
        );
      })()}

      {/* Seamless voice fallback / 2-minute switch warning */}
      {notice && (
        <div
          role="status"
          className="mx-4 mt-3 flex items-start gap-2.5 rounded-2xl border border-brand/30 bg-brand-soft px-3.5 py-2.5 text-xs font-medium text-ink"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
          <div className="flex flex-1 flex-col gap-1.5">
            <p className="leading-snug">{notice}</p>
            {!isTextMode &&
              /limit|browser-stimme/i.test(notice) && (
                <button
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    onChangePracticeMode('text');
                  }}
                  className="inline-flex self-start items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95"
                >
                  <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Im Schreib-Modus weitermachen</span>
                </button>
              )}
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Hinweis schließen"
            className="rounded-lg p-1 text-ink-muted hover:bg-card/60"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="mx-4 mt-3 flex items-start gap-2.5 rounded-2xl border border-danger/30 bg-danger-soft p-3.5 text-sm text-ink"
        >
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-danger"
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="leading-snug">{error}</p>
            <div className="flex flex-wrap items-center gap-3">
              {needsSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-sm font-semibold text-danger underline underline-offset-2"
                >
                  Einstellungen öffnen
                </button>
              )}
              {!isTextMode && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    onChangePracticeMode('text');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-card px-2.5 py-1 text-xs font-semibold text-ink shadow-xs transition active:scale-95"
                >
                  <Keyboard className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  <span>Stattdessen schreiben</span>
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Hinweis schließen"
            className="rounded-lg p-1 text-ink-muted hover:bg-card/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
        {!isTextMode && !showTranscript ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 py-4 text-center">
            <div className="relative flex h-36 w-36 items-center justify-center">
              {(status === 'listening' || status === 'speaking') && (
                <span
                  aria-hidden="true"
                  className={`animate-pulse-ring absolute inset-0 rounded-full ${
                    status === 'listening' ? 'bg-danger/25' : 'bg-brand/25'
                  }`}
                />
              )}
              <div
                className={`relative flex h-28 w-28 items-center justify-center rounded-full border-2 transition ${
                  status === 'listening'
                    ? 'border-danger bg-danger-soft text-danger'
                    : isSpeakingOrLoading
                      ? 'border-brand bg-brand-soft text-brand'
                      : 'border-line bg-card text-brand'
                }`}
              >
                {status === 'speaking' ? (
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((idx) => (
                      <span
                        key={idx}
                        className="animate-wave-bar w-2 rounded-full bg-brand"
                        style={{
                          height:
                            idx === 2 ? 44 : idx === 1 || idx === 3 ? 32 : 20,
                          animationDelay: `${idx * 0.12}s`,
                        }}
                      />
                    ))}
                  </div>
                ) : isBusy || status === 'loading-audio' ? (
                  <Loader2
                    className="h-10 w-10 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Mic className="h-10 w-10" aria-hidden="true" />
                )}
              </div>
            </div>

            <div className="flex max-w-sm flex-col gap-1.5">
              <p className="text-xl font-semibold text-ink">
                {statusInfo.label}
              </p>
              <p className="text-sm leading-relaxed text-ink-muted">
                {statusInfo.hint}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {lastAssistantMessage && (
                <button
                  type="button"
                  onClick={() =>
                    isSpeakingOrLoading
                      ? handleStopSpeaking()
                      : handleReplay(lastAssistantMessage.text)
                  }
                  disabled={status === 'listening' || isBusy}
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-line bg-card px-5 text-sm font-semibold text-ink shadow-xs transition hover:border-brand/50 active:scale-95 disabled:opacity-45"
                >
                  {isSpeakingOrLoading ? (
                    <>
                      <VolumeX
                        className="h-4 w-4 text-brand"
                        aria-hidden="true"
                      />
                      <span>Stopp</span>
                    </>
                  ) : (
                    <>
                      <Volume2
                        className="h-4 w-4 text-brand"
                        aria-hidden="true"
                      />
                      <span>Nochmal anhören</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowTranscript(true)}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-subtle px-5 text-sm font-medium text-ink transition hover:bg-line/70 active:scale-95"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Transkript zeigen</span>
              </button>
            </div>

            {messages.length <= 1 && scenario.tipDe && (
              <p className="max-w-xs rounded-2xl border border-line bg-card/70 px-4 py-3 text-xs leading-relaxed text-ink-muted">
                {scenario.tipDe}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.length <= 1 && scenario.tipDe && (
              <p className="rounded-2xl border border-line bg-card/70 px-4 py-3 text-xs leading-relaxed text-ink-muted">
                {scenario.tipDe}
              </p>
            )}

            {messages.map((msg) => {
              const isCoach = msg.role === 'assistant';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-1 ${
                    isCoach ? 'items-start' : 'items-end'
                  }`}
                >
                  <span className="px-1 text-xs font-medium text-ink-muted">
                    {isCoach ? 'Coach' : 'Du'}
                  </span>
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-base leading-relaxed shadow-xs ${
                      isCoach
                        ? 'rounded-tl-sm border border-line bg-card text-ink'
                        : 'rounded-tr-sm bg-brand text-brand-ink'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {isCoach && visibleTranslations[msg.id] && translations[msg.id] && (
                      <p className="mt-2 rounded-xl bg-subtle/90 px-3 py-2 text-sm leading-snug text-ink-muted">
                        <span className="font-semibold text-ink">DE: </span>
                        {translations[msg.id]}
                      </p>
                    )}
                    {isCoach && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReplay(msg.text)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand transition hover:opacity-85 active:scale-95"
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Anhören</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleTranslate(msg)}
                          disabled={translatingId === msg.id}
                          className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-3 py-1 text-xs font-semibold text-ink transition hover:bg-line/70 active:scale-95 disabled:opacity-60"
                        >
                          {translatingId === msg.id ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin text-brand"
                              aria-hidden="true"
                            />
                          ) : (
                            <Languages
                              className="h-3.5 w-3.5 text-brand"
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            {visibleTranslations[msg.id]
                              ? 'Ausblenden'
                              : 'Übersetzen'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {interimText && (
              <div className="flex flex-col items-end gap-1">
                <span className="px-1 text-xs font-medium text-ink-muted">
                  Du (live)
                </span>
                <div className="max-w-[88%] rounded-2xl rounded-tr-sm border border-dashed border-brand/50 bg-brand-soft/60 px-4 py-3 text-base leading-relaxed text-ink">
                  {interimText}
                </div>
              </div>
            )}

            {status === 'thinking' && (
              <div className="flex items-center gap-2 px-1 py-2 text-sm text-ink-muted">
                <Loader2
                  className="h-4 w-4 animate-spin text-brand"
                  aria-hidden="true"
                />
                <span>Denkt nach...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </main>

      {/* Bottom Dock: Text composer OR Voice Push-to-Talk */}
      <footer className="pb-safe border-t border-line bg-card px-4 pt-3 pb-4">
        {isTextMode ? (
          <div className="flex flex-col gap-2">
            <form onSubmit={handleSendDraft} className="flex items-end gap-2">
              <textarea
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendDraft(e);
                  }
                }}
                rows={2}
                placeholder="Schreibe deine Antwort auf Englisch..."
                className="max-h-32 flex-1 resize-none rounded-2xl border border-line bg-surface px-4 py-2.5 text-base leading-snug text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
                disabled={isBusy}
              />
              <button
                type="submit"
                disabled={!draftText.trim() || isBusy}
                aria-label="Nachricht senden"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand text-brand-ink transition hover:bg-brand-hover active:scale-95 disabled:opacity-45"
              >
                {isBusy ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </form>
            <p className="text-center text-[11px] text-ink-muted">
              Schreib-Modus · verbraucht kein Stimmen-Tageslimit
            </p>
          </div>
        ) : (
          <>
            {showKeyboard && (
              <form
                onSubmit={handleSendDraft}
                className="mb-3 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder="Oder kurz auf Englisch eintippen..."
                  className="h-12 flex-1 rounded-2xl border border-line bg-surface px-4 text-base text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
                  disabled={isBusy}
                />
                <button
                  type="submit"
                  disabled={!draftText.trim() || isBusy}
                  aria-label="Nachricht senden"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand text-brand-ink transition hover:bg-brand-hover active:scale-95 disabled:opacity-45"
                >
                  <Send className="h-5 w-5" aria-hidden="true" />
                </button>
              </form>
            )}

            <div className="flex items-center justify-between gap-3">
              {/* Left slot: remaining voice quota */}
              <div className="flex w-20 flex-col items-start">
                <span className="text-[11px] font-medium text-ink-muted">
                  KI-Rest
                </span>
                <span
                  className="text-xs font-semibold text-ink"
                  aria-live="polite"
                >
                  {voiceBadgeText}
                </span>
              </div>

              {/* Center: Large Push-to-Talk button */}
              <div className="relative flex items-center justify-center">
                {status === 'listening' && (
                  <span
                    aria-hidden="true"
                    className="animate-pulse-ring absolute h-24 w-24 rounded-full bg-danger/30"
                  />
                )}
                <button
                  type="button"
                  onClick={handleToggleRecording}
                  disabled={isBusy}
                  aria-label={
                    status === 'listening'
                      ? 'Aufnahme stoppen und senden'
                      : 'Aufnahme starten'
                  }
                  aria-pressed={status === 'listening'}
                  className={`relative flex h-24 w-24 items-center justify-center rounded-full shadow-md transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-70 ${
                    status === 'listening'
                      ? 'bg-danger text-white hover:opacity-95'
                      : 'bg-brand text-brand-ink hover:bg-brand-hover'
                  }`}
                >
                  {isBusy ? (
                    <Loader2
                      className="h-9 w-9 animate-spin"
                      aria-hidden="true"
                    />
                  ) : status === 'listening' ? (
                    <Square
                      className="h-8 w-8 fill-current"
                      aria-hidden="true"
                    />
                  ) : (
                    <Mic className="h-10 w-10" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Right slot: quick inline keyboard toggle */}
              <div className="flex w-20 justify-end">
                <button
                  type="button"
                  onClick={() => setShowKeyboard((prev) => !prev)}
                  aria-pressed={showKeyboard}
                  aria-label="Texteingabe einblenden"
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl transition active:scale-95 ${
                    showKeyboard
                      ? 'bg-brand-soft text-brand'
                      : 'bg-subtle text-ink-muted hover:text-ink'
                  }`}
                >
                  <Keyboard className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <p className="mt-2.5 text-center text-xs text-ink-muted">
              {status === 'listening'
                ? 'Tippe auf Stopp, wenn du fertig bist'
                : 'Tippen zum Sprechen · Tippen zum Stoppen'}
            </p>
          </>
        )}
      </footer>

      {/* Translation XP confirmation modal */}
      {pendingTranslateMsg && (() => {
        const rawCost = getTranslationXpCost(pendingTranslateMsg.text);
        const xpInLevel = Math.max(0, progress.totalXp - progress.levelStartXp);
        const actualCost = Math.min(rawCost, xpInLevel);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="translate-confirm-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-xs sm:items-center"
          >
            <div className="flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-line bg-card p-5 shadow-xl">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                  <Languages className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-1">
                  <h2
                    id="translate-confirm-title"
                    className="text-base font-bold text-ink"
                  >
                    Nachricht übersetzen?
                  </h2>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    {actualCost > 0 ? (
                      <>
                        Das kostet dich{' '}
                        <strong className="text-ink">{actualCost} XP</strong>{' '}
                        (aktuell {xpInLevel} XP in Level {progress.level}). Dein
                        Level kannst du dabei nicht verlieren.
                      </>
                    ) : (
                      <>
                        Normalerweise kostet das {rawCost} XP – du bist gerade
                        bei 0 XP in Level {progress.level} und kannst nicht
                        absteigen.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingTranslateMsg(null)}
                  className="flex h-11 flex-1 items-center justify-center rounded-xl border border-line bg-subtle text-xs font-semibold text-ink transition active:scale-95"
                >
                  Erst selbst versuchen
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmTranslate()}
                  className="flex h-11 flex-1 items-center justify-center rounded-xl bg-brand text-xs font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95"
                >
                  {actualCost > 0
                    ? `Übersetzen (−${actualCost} XP)`
                    : 'Übersetzen'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* "Wie sage ich...?" Phrase Helper Modal */}
      {helpOpen && (() => {
        const xpInLevel = Math.max(0, progress.totalXp - progress.levelStartXp);
        const actualHelpCost = Math.min(5, xpInLevel);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="phrase-help-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          >
            <div className="pb-safe flex w-full max-w-md flex-col gap-4 rounded-t-3xl border border-line bg-card p-5 shadow-xl sm:rounded-3xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-brand" aria-hidden="true" />
                  <h2
                    id="phrase-help-title"
                    className="text-base font-bold text-ink"
                  >
                    Wie sage ich auf Englisch…?
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  aria-label="Hilfe schließen"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-subtle hover:text-ink"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleRequestPhraseHelp} className="flex gap-2">
                <input
                  type="text"
                  value={helpQuery}
                  onChange={(e) => setHelpQuery(e.target.value)}
                  placeholder="z. B. Kaution, umtauschen, ruhiges Zimmer..."
                  className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!helpQuery.trim() || helpLoading}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-brand-ink transition hover:bg-brand-hover disabled:opacity-50"
                >
                  {helpLoading && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {actualHelpCost > 0 ? `−${actualHelpCost} XP` : 'Fragen'}
                  </span>
                </button>
              </form>

              {helpError && (
                <p className="rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger">
                  {helpError}
                </p>
              )}

              {helpResult && (
                <div className="flex flex-col gap-2.5">
                  {[
                    { label: 'Einfach', text: helpResult.simpleEn },
                    { label: 'Sehr natürlich', text: helpResult.naturalEn },
                  ].map((opt) => (
                    <div
                      key={opt.label}
                      className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3.5"
                    >
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-brand">
                        {opt.label}
                      </span>
                      <p className="text-base font-bold text-ink">
                        „{opt.text}“
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReplay(opt.text)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-soft px-2.5 text-xs font-semibold text-brand"
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Anhören</span>
                        </button>
                        {(isTextMode || showKeyboard) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftText((prev) =>
                                prev ? `${prev} ${opt.text}` : opt.text,
                              );
                              setHelpOpen(false);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-subtle px-2.5 text-xs font-semibold text-ink"
                          >
                            <span>Übernehmen</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  <p className="text-xs leading-relaxed text-ink-muted">
                    {helpResult.tipDe}
                  </p>
                </div>
              )}

              <p className="text-[11px] text-ink-muted">
                Jede Abfrage kostet max. 5 XP (kein Level-Abstieg möglich).
              </p>
            </div>
          </div>
        );
      })()}

      {showTour && (
        <SpotlightTour
          steps={CHAT_TOUR_STEPS}
          onComplete={() => {
            onCompleteTour?.();
            if (
              !isTextMode &&
              !hasAutoPlayedRef.current &&
              settings.autoSpeak &&
              messages.length === 1 &&
              messages[0].role === 'assistant'
            ) {
              hasAutoPlayedRef.current = true;
              primeAudioPlayback();
              playVoice(messages[0].text);
            }
          }}
          onSkip={() => {
            onCompleteTour?.();
          }}
        />
      )}
    </div>
  );
}
