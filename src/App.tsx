import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, MessageCircle, Settings, ShieldAlert } from 'lucide-react';
import { findScenarioById, UNLOCKABLE_SCENARIOS } from './data/scenarios';
import { useTheme } from './hooks/useTheme';
import { generateFeedback } from './services/gemini';
import { computeProgressStats, getLevelInfo } from './services/progress';
import { isProxyConfigured } from './services/proxy';
import {
  addPhrase,
  clearAllSessions,
  loadBonusXp,
  loadCustomScenarios,
  loadPhrases,
  loadPrivacyAck,
  loadSessions,
  loadSettings,
  loadTourState,
  loadXpPenalty,
  markPrivacyAckDone,
  markTourDone,
  removeCustomScenario,
  removePhrase,
  removeSession,
  replaceCustomScenarios,
  replacePhrases,
  replaceSessions,
  resetAllTours,
  saveBonusXp,
  saveSettings,
  saveXpPenalty,
  togglePhraseMastered,
  upsertCustomScenario,
  upsertSession,
  type TourState,
} from './services/storage';
import {
  initOrLoadSyncCode,
  mergeCustomScenarios,
  mergeDailyUsage,
  mergePhrases,
  mergeSessions,
  pullCloudProfile,
  pushCloudProfile,
  saveSyncCode,
  type CloudSyncPayload,
  type SyncStatus,
} from './services/sync';
import {
  addPracticeSeconds,
  computeUsageSummary,
  loadDailyUsage,
  replaceDailyUsage,
  USAGE_CHANGED_EVENT,
} from './services/usage';
import type {
  AppSettings,
  ChatMessage,
  DailyUsage,
  FeedbackResult,
  PracticeMode,
  SavedPhrase,
  Scenario,
  SessionRecord,
  TabId,
} from './types';
import { ChatView } from './components/ChatView';
import { CustomScenarioModal } from './components/CustomScenarioModal';
import { FeedbackView } from './components/FeedbackView';
import { HomeView } from './components/HomeView';
import { PhrasebookView } from './components/PhrasebookView';
import { SettingsView } from './components/SettingsView';
import { SpotlightTour, type TourStep } from './components/SpotlightTour';
import {
  XpCelebrationOverlay,
  type XpCelebrationData,
} from './components/XpCelebrationOverlay';

const HOME_TOUR_STEPS: TourStep[] = [
  {
    title: 'Willkommen beim English Coach!',
    body: 'In 6 ganz kurzen Schritten zeige ich dir, wo du alles findest – komplett ohne Fachchinesisch. Du kannst jederzeit überspringen.',
  },
  {
    target: 'progress-card',
    title: 'Dein Level, Note & Sync-Code',
    body: 'Hier siehst du dein Level, deine Gesamtnote, dein Wochenziel und deinen Sync-Code – damit bleibt dein Fortschritt sicher in der Cloud.',
  },
  {
    target: 'usage-card',
    title: 'Heutige Übungszeit & Stimmen',
    body: 'Hier siehst du, wie lange du heute schon geübt hast und wie viel Zeit die natürlichen KI-Stimmen heute noch haben. Schreiben geht immer unbegrenzt.',
  },
  {
    target: 'daily-phrase',
    title: 'Alltags-Phrase des Tages',
    body: 'Jeden Tag wartet hier eine echte englische Alltags-Redewendung – direkt zum Anhören und mit einem Tipp in deiner Merkliste.',
  },
  {
    target: 'mode-toggle',
    title: 'Sprechen oder Schreiben',
    body: 'Wähle hier, ob du laut sprechen oder lieber in Ruhe schreiben möchtest – du kannst auch mitten im Gespräch wechseln.',
  },
  {
    target: 'scenarios-header',
    title: 'Szenarien, „+ Eigenes“ & Merkliste',
    body: 'Wähle eine Alltagssituation oder erstelle über „+ Eigenes“ dein eigenes Thema. Mit höheren Leveln schaltest du unten Profi-Szenarien frei – und in der Merkliste wartet das Nachsprech-Training!',
  },
];

type Mode = 'tabs' | 'chat' | 'feedback';

function createSession(
  scenario: Scenario,
  practiceMode: PracticeMode,
): SessionRecord {
  return {
    id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    scenarioId: scenario.id,
    scenarioTitle: scenario.title,
    createdAt: Date.now(),
    practiceMode,
    durationSeconds: 0,
    messages: [
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: scenario.openingLine,
        timestamp: Date.now(),
      },
    ],
  };
}

function buildPayload(
  sessions: SessionRecord[],
  phrases: SavedPhrase[],
  customScenarios: Scenario[],
  dailyUsage: DailyUsage,
  settings: AppSettings,
  xpPenaltyTotal: number,
  bonusXpTotal: number,
): CloudSyncPayload {
  return {
    version: 1,
    sessions,
    phrases,
    customScenarios,
    dailyUsage,
    xpPenaltyTotal,
    bonusXpTotal,
    preferences: {
      ttsProvider: settings.ttsProvider,
      groqVoice: settings.groqVoice,
      geminiVoice: settings.geminiVoice,
      preferredAccent: settings.preferredAccent,
      speechRate: settings.speechRate,
      autoSpeak: settings.autoSpeak,
      showTranscriptByDefault: settings.showTranscriptByDefault,
    },
  };
}

export function App() {
  const { preference, systemScheme, setPreference } = useTheme();

  const [tab, setTab] = useState<TabId>('home');
  const [mode, setMode] = useState<Mode>('tabs');
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('voice');

  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [phrases, setPhrases] = useState<SavedPhrase[]>(loadPhrases);
  const [sessions, setSessions] = useState<SessionRecord[]>(loadSessions);
  const [customScenarios, setCustomScenarios] =
    useState<Scenario[]>(loadCustomScenarios);
  const [dailyUsage, setDailyUsage] = useState<DailyUsage>(loadDailyUsage);
  const [xpPenaltyTotal, setXpPenaltyTotal] = useState<number>(loadXpPenalty);
  const [bonusXpTotal, setBonusXpTotal] = useState<number>(loadBonusXp);
  const [tourState, setTourState] = useState<TourState>(loadTourState);
  const [privacyAck, setPrivacyAck] = useState<boolean>(loadPrivacyAck);
  const [pendingScenarioAfterPrivacy, setPendingScenarioAfterPrivacy] =
    useState<Scenario | null>(null);

  const [pendingCelebration, setPendingCelebration] =
    useState<XpCelebrationData | null>(null);
  const [displayXpOverride, setDisplayXpOverride] = useState<number | null>(
    null,
  );
  const [xpBarPulseKey, setXpBarPulseKey] = useState(0);

  const [syncCode, setSyncCode] = useState<string>(
    () => initOrLoadSyncCode().code,
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isProxyConfigured() ? 'idle' : 'offline',
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const [activeSession, setActiveSession] = useState<SessionRecord | null>(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const [scenarioModalOpen, setScenarioModalOpen] = useState(false);
  const [editingScenario, setEditingScenario] = useState<Scenario | null>(null);

  const initialPullDoneRef = useRef(false);
  const pushTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef({
    sessions,
    phrases,
    customScenarios,
    dailyUsage,
    settings,
    syncCode,
    xpPenaltyTotal,
    bonusXpTotal,
  });
  latestStateRef.current = {
    sessions,
    phrases,
    customScenarios,
    dailyUsage,
    settings,
    syncCode,
    xpPenaltyTotal,
    bonusXpTotal,
  };

  // Keep daily usage synced whenever TTS or session timers update it
  useEffect(() => {
    const sync = () => setDailyUsage(loadDailyUsage());
    window.addEventListener(USAGE_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(USAGE_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const performPush = useCallback(async (overrideCode?: string) => {
    if (!isProxyConfigured()) return;
    const state = latestStateRef.current;
    const targetCode = overrideCode ?? state.syncCode;
    setSyncStatus('syncing');
    try {
      const payload = buildPayload(
        state.sessions,
        state.phrases,
        state.customScenarios,
        state.dailyUsage,
        state.settings,
        state.xpPenaltyTotal,
        state.bonusXpTotal,
      );
      await pushCloudProfile(targetCode, payload);
      setSyncStatus('synced');
      setLastSyncedAt(Date.now());
    } catch {
      setSyncStatus('error');
    }
  }, []);

  const pullAndMerge = useCallback(
    async (targetCode: string, pushBackIfNeeded = true) => {
      if (!isProxyConfigured()) return { found: false };
      setSyncStatus('syncing');
      try {
        const res = await pullCloudProfile(targetCode);
        const state = latestStateRef.current;

        if (res.found && res.payload) {
          const mergedSessions = Array.isArray(res.payload.sessions)
            ? replaceSessions(mergeSessions(state.sessions, res.payload.sessions))
            : state.sessions;
          const mergedPhrases = Array.isArray(res.payload.phrases)
            ? replacePhrases(mergePhrases(state.phrases, res.payload.phrases))
            : state.phrases;
          const mergedCustom = Array.isArray(res.payload.customScenarios)
            ? replaceCustomScenarios(
                mergeCustomScenarios(
                  state.customScenarios,
                  res.payload.customScenarios,
                ),
              )
            : state.customScenarios;
          const mergedUsage = res.payload.dailyUsage
            ? replaceDailyUsage(
                mergeDailyUsage(state.dailyUsage, res.payload.dailyUsage),
              )
            : state.dailyUsage;
          const mergedPenalty = saveXpPenalty(
            Math.max(
              state.xpPenaltyTotal,
              typeof res.payload.xpPenaltyTotal === 'number'
                ? res.payload.xpPenaltyTotal
                : 0,
            ),
          );
          const mergedBonusXp = saveBonusXp(
            Math.max(
              state.bonusXpTotal,
              typeof res.payload.bonusXpTotal === 'number'
                ? res.payload.bonusXpTotal
                : 0,
            ),
          );

          let nextSettings = state.settings;
          if (res.payload.preferences) {
            nextSettings = {
              ...state.settings,
              ...res.payload.preferences,
            };
            saveSettings(nextSettings);
          }

          setSessions(mergedSessions);
          setPhrases(mergedPhrases);
          setCustomScenarios(mergedCustom);
          setDailyUsage(mergedUsage);
          setXpPenaltyTotal(mergedPenalty);
          setBonusXpTotal(mergedBonusXp);
          setSettings(nextSettings);

          latestStateRef.current = {
            sessions: mergedSessions,
            phrases: mergedPhrases,
            customScenarios: mergedCustom,
            dailyUsage: mergedUsage,
            settings: nextSettings,
            syncCode: targetCode,
            xpPenaltyTotal: mergedPenalty,
            bonusXpTotal: mergedBonusXp,
          };

          if (pushBackIfNeeded) {
            await pushCloudProfile(
              targetCode,
              buildPayload(
                mergedSessions,
                mergedPhrases,
                mergedCustom,
                mergedUsage,
                nextSettings,
                mergedPenalty,
                mergedBonusXp,
              ),
            );
          }
        } else if (pushBackIfNeeded) {
          const hasLocalData =
            state.sessions.length > 0 ||
            state.phrases.length > 0 ||
            state.customScenarios.length > 0;
          if (hasLocalData) {
            await pushCloudProfile(
              targetCode,
              buildPayload(
                state.sessions,
                state.phrases,
                state.customScenarios,
                state.dailyUsage,
                state.settings,
                state.xpPenaltyTotal,
                state.bonusXpTotal,
              ),
            );
          }
        }

        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
        return { found: res.found };
      } catch (err) {
        setSyncStatus('error');
        throw err;
      }
    },
    [],
  );

  // Pull from Supabase once on app load
  useEffect(() => {
    if (!isProxyConfigured() || initialPullDoneRef.current) return;
    initialPullDoneRef.current = true;
    void pullAndMerge(syncCode, true).catch(() => {
      // handled via syncStatus
    });
  }, [pullAndMerge, syncCode]);

  // Debounced auto-push whenever progress or preferences change
  // (dailyUsage is piggybacked onto these pushes + handleGoHome to avoid pushing every 5s timer tick)
  useEffect(() => {
    if (!isProxyConfigured() || !initialPullDoneRef.current) return;
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
    }
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      void performPush();
    }, 1600);
    return () => {
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
      }
    };
  }, [
    sessions,
    phrases,
    customScenarios,
    settings,
    xpPenaltyTotal,
    bonusXpTotal,
    performPush,
  ]);

  const handleConnectSyncCode = useCallback(
    async (newCode: string): Promise<{ found: boolean }> => {
      const clean = saveSyncCode(newCode);
      setSyncCode(clean);
      latestStateRef.current.syncCode = clean;
      return pullAndMerge(clean, true);
    },
    [pullAndMerge],
  );

  const handleSyncNow = useCallback(async () => {
    try {
      await pullAndMerge(latestStateRef.current.syncCode, true);
    } catch {
      // status already updated
    }
  }, [pullAndMerge]);

  const progress = useMemo(
    () => computeProgressStats(sessions, xpPenaltyTotal, bonusXpTotal),
    [sessions, xpPenaltyTotal, bonusXpTotal],
  );

  const handleSpendTranslationXp = useCallback((cost: number): number => {
    const state = latestStateRef.current;
    const currentStats = computeProgressStats(
      state.sessions,
      state.xpPenaltyTotal,
      state.bonusXpTotal,
    );
    const availableInLevel = Math.max(
      0,
      currentStats.totalXp - currentStats.levelStartXp,
    );
    const actualDeducted = Math.min(Math.max(0, cost), availableInLevel);
    if (actualDeducted <= 0) return 0;

    const nextPenalty = saveXpPenalty(state.xpPenaltyTotal + actualDeducted);
    setXpPenaltyTotal(nextPenalty);
    latestStateRef.current.xpPenaltyTotal = nextPenalty;
    return actualDeducted;
  }, []);

  const queueXpCelebration = useCallback((fromXp: number, xpEarned: number) => {
    if (xpEarned <= 0) return;
    const toXp = fromXp + xpEarned;
    const fromInfo = getLevelInfo(fromXp);
    const toInfo = getLevelInfo(toXp);
    const unlockedScenarios = UNLOCKABLE_SCENARIOS.filter((s) => {
      const req = s.requiredLevel ?? 99;
      return req > fromInfo.level && req <= toInfo.level;
    });
    setPendingCelebration((prev) => {
      if (!prev) {
        return {
          xpEarned,
          fromXp,
          toXp,
          fromLevel: fromInfo.level,
          toLevel: toInfo.level,
          toLevelTitle: toInfo.levelTitle,
          unlockedScenarios,
        };
      }
      const combinedToXp = prev.toXp + xpEarned;
      const combinedToInfo = getLevelInfo(combinedToXp);
      const combinedUnlocked = UNLOCKABLE_SCENARIOS.filter((s) => {
        const req = s.requiredLevel ?? 99;
        return req > prev.fromLevel && req <= combinedToInfo.level;
      });
      return {
        xpEarned: prev.xpEarned + xpEarned,
        fromXp: prev.fromXp,
        toXp: combinedToXp,
        fromLevel: prev.fromLevel,
        toLevel: combinedToInfo.level,
        toLevelTitle: combinedToInfo.levelTitle,
        unlockedScenarios: combinedUnlocked,
      };
    });
  }, []);

  const handleAwardBonusXp = useCallback(
    (xp: number) => {
      const add = Math.max(0, Math.round(xp));
      if (add <= 0) return;
      const state = latestStateRef.current;
      const before = computeProgressStats(
        state.sessions,
        state.xpPenaltyTotal,
        state.bonusXpTotal,
      );
      const next = saveBonusXp(state.bonusXpTotal + add);
      setBonusXpTotal(next);
      latestStateRef.current.bonusXpTotal = next;
      queueXpCelebration(before.totalXp, add);
    },
    [queueXpCelebration],
  );
  const usageSummary = useMemo(
    () => computeUsageSummary(dailyUsage, settings.ttsProvider),
    [dailyUsage, settings.ttsProvider],
  );

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  }, []);

  const startScenarioNow = useCallback(
    (scenario: Scenario) => {
      const fresh = createSession(scenario, practiceMode);
      setActiveSession(fresh);
      setFeedbackError(null);
      setFeedbackLoading(false);
      setMode('chat');
    },
    [practiceMode],
  );

  const handleStartScenario = useCallback(
    (scenario: Scenario) => {
      if (!privacyAck) {
        setPendingScenarioAfterPrivacy(scenario);
        return;
      }
      startScenarioNow(scenario);
    },
    [privacyAck, startScenarioNow],
  );

  const handleChangeSessionMode = useCallback((nextMode: PracticeMode) => {
    setPracticeMode(nextMode);
    setActiveSession((prev) => {
      if (!prev) return prev;
      return { ...prev, practiceMode: nextMode };
    });
  }, []);

  const handleDurationTick = useCallback(
    (deltaSeconds: number) => {
      const activeMode = activeSession?.practiceMode ?? practiceMode;
      addPracticeSeconds(activeMode, deltaSeconds);
      setActiveSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          durationSeconds: (prev.durationSeconds ?? 0) + deltaSeconds,
        };
      });
    },
    [activeSession?.practiceMode, practiceMode],
  );

  const handleMessagesChange = useCallback((messages: ChatMessage[]) => {
    setActiveSession((prev) => {
      if (!prev) return prev;
      const updated: SessionRecord = { ...prev, messages };
      const hasUserReply = messages.some((m) => m.role === 'user');
      if (hasUserReply) {
        setSessions(upsertSession(updated));
      }
      return updated;
    });
  }, []);

  const runFeedbackAnalysis = useCallback(
    async (session: SessionRecord) => {
      setFeedbackLoading(true);
      setFeedbackError(null);
      const scenario = findScenarioById(session.scenarioId, customScenarios);
      const sessionMode: PracticeMode = session.practiceMode ?? 'voice';
      const hadPreviousFeedback = Boolean(session.feedback?.xpEarned);
      const stateBefore = latestStateRef.current;
      const statsBefore = computeProgressStats(
        stateBefore.sessions,
        stateBefore.xpPenaltyTotal,
        stateBefore.bonusXpTotal,
      );
      try {
        const result: FeedbackResult = await generateFeedback({
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          scenario,
          messages: session.messages,
          practiceMode: sessionMode,
        });
        const updated: SessionRecord = {
          ...session,
          practiceMode: sessionMode,
          feedback: result,
        };
        setActiveSession(updated);
        setSessions(upsertSession(updated));
        if (!hadPreviousFeedback && (result.xpEarned ?? 0) > 0) {
          queueXpCelebration(statsBefore.totalXp, result.xpEarned!);
        }
      } catch (err) {
        setFeedbackError(
          err instanceof Error
            ? err.message
            : 'Die Auswertung hat leider nicht geklappt.',
        );
      } finally {
        setFeedbackLoading(false);
      }
    },
    [customScenarios, queueXpCelebration, settings.geminiApiKey, settings.geminiModel],
  );

  const handleRequestFeedback = useCallback(() => {
    if (!activeSession) return;
    setMode('feedback');
    void runFeedbackAnalysis(activeSession);
  }, [activeSession, runFeedbackAnalysis]);

  const handleOpenSavedSession = useCallback(
    (session: SessionRecord) => {
      setActiveSession(session);
      setFeedbackError(null);
      setMode('feedback');
      if (!session.feedback) {
        void runFeedbackAnalysis(session);
      }
    },
    [runFeedbackAnalysis],
  );

  const handleSavePhrase = useCallback(
    (entry: {
      phrase: string;
      insteadOf?: string;
      explanationDe: string;
      scenarioTitle: string;
      kind: 'natural' | 'correction';
    }) => {
      setPhrases(addPhrase(entry));
    },
    [],
  );

  const handleSaveCustomScenario = useCallback((scenario: Scenario) => {
    setCustomScenarios(upsertCustomScenario(scenario));
    setScenarioModalOpen(false);
    setEditingScenario(null);
  }, []);

  const handleDeleteCustomScenario = useCallback((id: string) => {
    setCustomScenarios(removeCustomScenario(id));
  }, []);

  const handleGoHome = useCallback(() => {
    setMode('tabs');
    setTab('home');
    setFeedbackError(null);
    setFeedbackLoading(false);
    if (isProxyConfigured() && initialPullDoneRef.current) {
      void performPush();
    }
  }, [performPush]);

  const handleOpenSettingsFromChat = useCallback(() => {
    setMode('tabs');
    setTab('settings');
  }, []);

  if (mode === 'chat' && activeSession) {
    const scenario = findScenarioById(activeSession.scenarioId, customScenarios);
    return (
      <ChatView
        scenario={scenario}
        messages={activeSession.messages}
        settings={settings}
        practiceMode={activeSession.practiceMode ?? practiceMode}
        usage={usageSummary}
        progress={progress}
        showTour={!tourState.chatDone}
        onCompleteTour={() => setTourState(markTourDone('chat'))}
        onSpendTranslationXp={handleSpendTranslationXp}
        onChangePracticeMode={handleChangeSessionMode}
        onDurationTick={handleDurationTick}
        onMessagesChange={handleMessagesChange}
        onRequestFeedback={handleRequestFeedback}
        onBack={handleGoHome}
        onOpenSettings={handleOpenSettingsFromChat}
      />
    );
  }

  if (mode === 'feedback' && activeSession) {
    const scenario = findScenarioById(activeSession.scenarioId, customScenarios);
    return (
      <FeedbackView
        scenario={scenario}
        messages={activeSession.messages}
        practiceMode={activeSession.practiceMode ?? 'voice'}
        feedback={activeSession.feedback ?? null}
        loading={feedbackLoading}
        error={feedbackError}
        savedPhrases={phrases}
        settings={settings}
        onSavePhrase={handleSavePhrase}
        onRetry={() => void runFeedbackAnalysis(activeSession)}
        onPracticeAgain={() => handleStartScenario(scenario)}
        onGoHome={handleGoHome}
      />
    );
  }

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: typeof MessageCircle;
  }> = [
    { id: 'home', label: 'Üben', icon: MessageCircle },
    { id: 'phrasebook', label: 'Merkliste', icon: Bookmark },
    { id: 'settings', label: 'Einstellungen', icon: Settings },
  ];

  return (
    <div className="min-h-dvh bg-surface text-ink">
      <main className="pt-safe">
        {tab === 'home' && (
          <HomeView
            hasGeminiKey={settings.geminiApiKey.trim().length > 0}
            phraseCount={phrases.length}
            savedPhrases={phrases}
            settings={settings}
            customScenarios={customScenarios}
            practiceMode={practiceMode}
            progress={progress}
            usage={usageSummary}
            syncCode={syncCode}
            syncStatus={syncStatus}
            displayXpOverride={displayXpOverride}
            xpBarPulseKey={xpBarPulseKey}
            onChangePracticeMode={setPracticeMode}
            onSelectScenario={handleStartScenario}
            onSaveDailyPhrase={handleSavePhrase}
            onOpenCreateScenario={() => {
              setEditingScenario(null);
              setScenarioModalOpen(true);
            }}
            onEditCustomScenario={(scenario) => {
              setEditingScenario(scenario);
              setScenarioModalOpen(true);
            }}
            onDeleteCustomScenario={handleDeleteCustomScenario}
            onOpenSettings={() => setTab('settings')}
            onOpenPhrasebook={() => setTab('phrasebook')}
          />
        )}

        {tab === 'phrasebook' && (
          <PhrasebookView
            phrases={phrases}
            sessions={sessions}
            settings={settings}
            onToggleMastered={(id) => setPhrases(togglePhraseMastered(id))}
            onDeletePhrase={(id) => setPhrases(removePhrase(id))}
            onAwardBonusXp={handleAwardBonusXp}
            onOpenSession={handleOpenSavedSession}
            onDeleteSession={(id) => setSessions(removeSession(id))}
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            settings={settings}
            themePreference={preference}
            systemScheme={systemScheme}
            sessionCount={sessions.length}
            syncCode={syncCode}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            onSyncNow={handleSyncNow}
            onConnectSyncCode={handleConnectSyncCode}
            onReplayTour={() => {
              setTourState(resetAllTours());
              setTab('home');
            }}
            onUpdateSettings={handleUpdateSettings}
            onChangeTheme={setPreference}
            onClearHistory={() => {
              setSessions(clearAllSessions());
              const resetPenalty = saveXpPenalty(0);
              setXpPenaltyTotal(resetPenalty);
              latestStateRef.current.xpPenaltyTotal = resetPenalty;
            }}
          />
        )}
      </main>

      {scenarioModalOpen && (
        <CustomScenarioModal
          settings={settings}
          editing={editingScenario}
          onSave={handleSaveCustomScenario}
          onClose={() => {
            setScenarioModalOpen(false);
            setEditingScenario(null);
          }}
        />
      )}

      {pendingScenarioAfterPrivacy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-notice-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-4 backdrop-blur-xs sm:items-center"
        >
          <div className="flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-line bg-card p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1">
                <h2
                  id="privacy-notice-title"
                  className="text-base font-bold text-ink"
                >
                  Kurzer Datenschutz-Hinweis
                </h2>
                <p className="text-sm leading-relaxed text-ink-muted">
                  Deine Übungsgespräche werden zur Sprachverarbeitung kurz an
                  KI-Dienste (Google &amp; Groq) gesendet. Bitte nenne dabei{' '}
                  <strong className="text-ink">
                    keine sensiblen persönlichen Daten
                  </strong>{' '}
                  (z. B. echte Adresse, Passwörter, Bank- oder Ausweisdaten) –
                  erfinde für Rollenspiele einfach Fantasie-Angaben!
                </p>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingScenarioAfterPrivacy(null)}
                className="flex h-11 flex-1 items-center justify-center rounded-xl border border-line bg-subtle text-xs font-semibold text-ink transition active:scale-95"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = pendingScenarioAfterPrivacy;
                  setPrivacyAck(markPrivacyAckDone());
                  setPendingScenarioAfterPrivacy(null);
                  startScenarioNow(chosen);
                }}
                className="flex h-11 flex-1 items-center justify-center rounded-xl bg-brand text-xs font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95"
              >
                Verstanden – los geht’s!
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'home' && !tourState.homeDone && !scenarioModalOpen && (
        <SpotlightTour
          steps={HOME_TOUR_STEPS}
          onComplete={() => setTourState(markTourDone('home'))}
          onSkip={() => setTourState(markTourDone('home'))}
        />
      )}

      {tab === 'home' &&
        tourState.homeDone &&
        !scenarioModalOpen &&
        pendingCelebration && (
          <XpCelebrationOverlay
            data={pendingCelebration}
            onDisplayXpChange={setDisplayXpOverride}
            onBarPulse={() => setXpBarPulseKey((k) => k + 1)}
            onDone={() => {
              setPendingCelebration(null);
              setDisplayXpOverride(null);
            }}
          />
        )}

      <nav
        aria-label="Hauptnavigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 backdrop-blur"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold transition ${
                  active ? 'text-brand' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
