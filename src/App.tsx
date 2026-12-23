import { useCallback, useState } from 'react';
import { Bookmark, MessageCircle, Settings } from 'lucide-react';
import { getScenarioById } from './data/scenarios';
import { useTheme } from './hooks/useTheme';
import { generateFeedback } from './services/gemini';
import {
  addPhrase,
  clearAllSessions,
  loadPhrases,
  loadSessions,
  loadSettings,
  removePhrase,
  removeSession,
  saveSettings,
  togglePhraseMastered,
  upsertSession,
} from './services/storage';
import type {
  AppSettings,
  ChatMessage,
  FeedbackResult,
  SavedPhrase,
  Scenario,
  SessionRecord,
  TabId,
} from './types';
import { ChatView } from './components/ChatView';
import { FeedbackView } from './components/FeedbackView';
import { HomeView } from './components/HomeView';
import { PhrasebookView } from './components/PhrasebookView';
import { SettingsView } from './components/SettingsView';

type Mode = 'tabs' | 'chat' | 'feedback';

function createSession(scenario: Scenario): SessionRecord {
  return {
    id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    scenarioId: scenario.id,
    scenarioTitle: scenario.title,
    createdAt: Date.now(),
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

export function App() {
  const { preference, systemScheme, setPreference } = useTheme();

  const [tab, setTab] = useState<TabId>('home');
  const [mode, setMode] = useState<Mode>('tabs');

  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [phrases, setPhrases] = useState<SavedPhrase[]>(loadPhrases);
  const [sessions, setSessions] = useState<SessionRecord[]>(loadSessions);

  const [activeSession, setActiveSession] = useState<SessionRecord | null>(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleStartScenario = useCallback((scenario: Scenario) => {
    const fresh = createSession(scenario);
    setActiveSession(fresh);
    setFeedbackError(null);
    setFeedbackLoading(false);
    setMode('chat');
  }, []);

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
      const scenario = getScenarioById(session.scenarioId);
      try {
        const result: FeedbackResult = await generateFeedback({
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          scenario,
          messages: session.messages,
        });
        const updated: SessionRecord = { ...session, feedback: result };
        setActiveSession(updated);
        setSessions(upsertSession(updated));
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
    [settings.geminiApiKey, settings.geminiModel],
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

  const handleGoHome = useCallback(() => {
    setMode('tabs');
    setTab('home');
    setFeedbackError(null);
    setFeedbackLoading(false);
  }, []);

  const handleOpenSettingsFromChat = useCallback(() => {
    setMode('tabs');
    setTab('settings');
  }, []);

  if (mode === 'chat' && activeSession) {
    const scenario = getScenarioById(activeSession.scenarioId);
    return (
      <ChatView
        scenario={scenario}
        messages={activeSession.messages}
        settings={settings}
        onMessagesChange={handleMessagesChange}
        onRequestFeedback={handleRequestFeedback}
        onBack={handleGoHome}
        onOpenSettings={handleOpenSettingsFromChat}
      />
    );
  }

  if (mode === 'feedback' && activeSession) {
    const scenario = getScenarioById(activeSession.scenarioId);
    return (
      <FeedbackView
        scenario={scenario}
        messages={activeSession.messages}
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

  const navItems: Array<{ id: TabId; label: string; icon: typeof MessageCircle }> = [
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
            hasGroqKey={settings.groqApiKey.trim().length > 0}
            sessionCount={sessions.length}
            phraseCount={phrases.length}
            onSelectScenario={handleStartScenario}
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
            onUpdateSettings={handleUpdateSettings}
            onChangeTheme={setPreference}
            onClearHistory={() => setSessions(clearAllSessions())}
          />
        )}
      </main>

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
