import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Info,
  Keyboard,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppSettings, ChatMessage, Scenario, VoiceStatus } from '../types';
import { sendConversationTurn } from '../services/gemini';
import { isProxyConfigured } from '../services/proxy';
import { SpeechRecorder } from '../services/stt';
import {
  buildSpeakOptions,
  primeAudioPlayback,
  speakText,
  stopSpeaking,
} from '../services/tts';

interface ChatViewProps {
  scenario: Scenario;
  messages: ChatMessage[];
  settings: AppSettings;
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
  onMessagesChange,
  onRequestFeedback,
  onBack,
  onOpenSettings,
}: ChatViewProps) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [showTranscript, setShowTranscript] = useState<boolean>(
    settings.showTranscriptByDefault,
  );
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [needsSettings, setNeedsSettings] = useState(false);

  const recorderRef = useRef<SpeechRecorder | null>(null);
  const stopTtsRef = useRef<(() => void) | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const hasAutoPlayedRef = useRef(false);
  const mountedRef = useRef(true);

  messagesRef.current = messages;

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
    }, 6500);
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

  // Auto-speak the opening greeting once when entering a fresh chat
  useEffect(() => {
    mountedRef.current = true;
    recorderRef.current = new SpeechRecorder();

    if (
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
      recorderRef.current?.cancel();
      stopTtsRef.current?.();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (showTranscript) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, interimText, showTranscript]);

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
        const replyText = await sendConversationTurn({
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          scenario,
          messages: updated,
        });

        if (!mountedRef.current) return;

        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: Date.now(),
        };
        onMessagesChange([...updated, assistantMsg]);

        if (settings.autoSpeak) {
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

    // Stop active speech output before opening the mic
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
    primeAudioPlayback();
    const text = draftText.trim();
    if (!text || status === 'thinking' || status === 'transcribing') return;
    stopTtsRef.current?.();
    stopSpeaking();
    setDraftText('');
    await submitUserText(text);
  };

  const handleReplay = (text: string) => {
    primeAudioPlayback();
    playVoice(text);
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
  const usingGroq = settings.groqApiKey.trim().length > 0 || isProxyConfigured();

  return (
    <div className="mx-auto flex h-dvh w-full max-w-2xl flex-col bg-surface">
      {/* Top Bar */}
      <header className="pt-safe sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-card/95 px-3 py-2.5 backdrop-blur">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Zurück zur Szenario-Auswahl"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink transition hover:bg-subtle active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold text-ink">
            {scenario.title}
          </h1>
          <p className="truncate text-xs text-ink-muted">{scenario.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowTranscript((prev) => !prev)}
          aria-pressed={showTranscript}
          aria-label={
            showTranscript ? 'Transkript ausblenden' : 'Transkript anzeigen'
          }
          className={`flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium transition active:scale-95 ${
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
          <span className="hidden sm:inline">Text</span>
        </button>

        <button
          type="button"
          onClick={handleFinish}
          disabled={userMessageCount === 0 || isBusy}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-sm font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Feedback</span>
        </button>
      </header>

      {/* Seamless voice fallback notice */}
      {notice && (
        <div
          role="status"
          className="mx-4 mt-3 flex items-center gap-2.5 rounded-2xl border border-brand/30 bg-brand-soft px-3.5 py-2.5 text-xs font-medium text-ink"
        >
          <Info className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
          <p className="flex-1 leading-snug">{notice}</p>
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
            {needsSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="self-start text-sm font-semibold text-danger underline underline-offset-2"
              >
                Einstellungen öffnen
              </button>
            )}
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

      {/* Main Content: Listening-first OR Transcript */}
      <main className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
        {!showTranscript ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 py-4 text-center">
            {/* Calm visual voice indicator */}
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

            {messages.length <= 1 && (
              <p className="max-w-xs rounded-2xl border border-line bg-card/70 px-4 py-3 text-xs leading-relaxed text-ink-muted">
                {scenario.tipDe}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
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
                    {isCoach && (
                      <button
                        type="button"
                        onClick={() => handleReplay(msg.text)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand transition hover:opacity-85 active:scale-95"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Anhören</span>
                      </button>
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

      {/* Bottom Voice Control Dock */}
      <footer className="pb-safe border-t border-line bg-card px-4 pt-3 pb-4">
        {showKeyboard && (
          <form
            onSubmit={handleSendDraft}
            className="mb-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Oder hier auf Englisch eintippen..."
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
          {/* Left slot: engine label */}
          <div className="flex w-20 flex-col items-start">
            <span className="text-[11px] font-medium text-ink-muted">
              {usingGroq ? 'Groq' : 'Browser'}
            </span>
            <span
              className="text-xs font-semibold text-ink"
              aria-live="polite"
            >
              {statusInfo.label}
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
                <Loader2 className="h-9 w-9 animate-spin" aria-hidden="true" />
              ) : status === 'listening' ? (
                <Square className="h-8 w-8 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="h-10 w-10" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Right slot: keyboard fallback toggle */}
          <div className="flex w-20 justify-end">
            <button
              type="button"
              onClick={() => setShowKeyboard((prev) => !prev)}
              aria-pressed={showKeyboard}
              aria-label="Texteingabe umschalten"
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
      </footer>
    </div>
  );
}
