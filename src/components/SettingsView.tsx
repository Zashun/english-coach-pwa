import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Monitor,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import type {
  AccentOption,
  AppSettings,
  GeminiVoiceId,
  GroqVoiceId,
  ThemePreference,
  TtsProvider,
} from '../types';
import { GEMINI_MODELS, testGeminiConnection } from '../services/gemini';
import { isProxyConfigured } from '../services/proxy';
import {
  buildSpeakOptions,
  GEMINI_VOICES,
  GROQ_VOICES,
  primeAudioPlayback,
  speakText,
} from '../services/tts';
import { useVoices } from '../hooks/useVoices';

interface SettingsViewProps {
  settings: AppSettings;
  themePreference: ThemePreference;
  systemScheme: 'light' | 'dark';
  sessionCount: number;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onChangeTheme: (pref: ThemePreference) => void;
  onClearHistory: () => void;
}

export function SettingsView({
  settings,
  themePreference,
  systemScheme,
  sessionCount,
  onUpdateSettings,
  onChangeTheme,
  onClearHistory,
}: SettingsViewProps) {
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [geminiTestResult, setGeminiTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testingVoice, setTestingVoice] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const proxyActive = isProxyConfigured();
  const { voices, isSupported: ttsSupported } = useVoices(settings.preferredAccent);

  const handleTestGemini = async () => {
    setTestingGemini(true);
    setGeminiTestResult(null);
    try {
      await testGeminiConnection(settings.geminiApiKey, settings.geminiModel);
      setGeminiTestResult({
        ok: true,
        message: 'Verbindung klappt! Gemini ist einsatzbereit.',
      });
    } catch (err) {
      setGeminiTestResult({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Verbindung fehlgeschlagen.',
      });
    } finally {
      setTestingGemini(false);
    }
  };

  const handleTestVoice = () => {
    primeAudioPlayback();
    setVoiceNotice(null);
    setVoiceError(null);
    setTestingVoice(true);

    const sample =
      settings.ttsProvider === 'browser' && settings.preferredAccent === 'en-GB'
        ? "Hello there! It's lovely to practise everyday English together."
        : "Hey there! It's really lovely to practice everyday English together. How is your day going?";

    speakText(
      sample,
      buildSpeakOptions(settings, {
        bypassCooldown: true,
        onLoading: () => setTestingVoice(true),
        onStart: () => setTestingVoice(true),
        onEnd: () => setTestingVoice(false),
        onNotice: (msg) => setVoiceNotice(msg),
        onError: (msg) => setVoiceError(msg),
      }),
    );
  };

  const providerOptions: Array<{
    id: TtsProvider;
    title: string;
    subtitle: string;
    icon: typeof Zap;
  }> = [
    {
      id: 'groq',
      title: 'Groq Orpheus',
      subtitle: 'Sehr schnell, klar & natürlich',
      icon: Zap,
    },
    {
      id: 'gemini',
      title: 'Google Gemini',
      subtitle: 'Besonders warm & ausdrucksstark',
      icon: Sparkles,
    },
    {
      id: 'browser',
      title: 'Browser-Stimme',
      subtitle: 'Offline & ohne API-Limit (einfacher Klang)',
      icon: Volume2,
    },
  ];

  const accents: Array<{ id: AccentOption; label: string }> = [
    { id: 'en-GB', label: 'Britisch (en-GB)' },
    { id: 'en-US', label: 'Amerikanisch (en-US)' },
  ];

  const themeOptions: Array<{
    id: ThemePreference;
    label: string;
    icon: typeof Sun;
  }> = [
    {
      id: 'system',
      label: `System (${systemScheme === 'dark' ? 'aktuell Dunkel' : 'aktuell Hell'})`,
      icon: Monitor,
    },
    { id: 'light', label: 'Hell', icon: Sun },
    { id: 'dark', label: 'Dunkel', icon: Moon },
  ];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6 pb-28">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Einstellungen
        </h1>
        <p className="text-sm text-ink-muted">
          Wähle deine Lieblingsstimme und verwalte lokale Einstellungen.
        </p>
      </header>

      {/* Voice & KI TTS */}
      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-4 shadow-xs">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-ink">
            KI-Stimme &amp; Aussprache
          </h2>
          <p className="text-xs leading-relaxed text-ink-muted">
            Läuft das kostenlose Limit eines Anbieters voll, wechselt die App automatisch und nahtlos mit einem kurzen Hinweis zum anderen.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {providerOptions.map((opt) => {
            const Icon = opt.icon;
            const active = settings.ttsProvider === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onUpdateSettings({ ttsProvider: opt.id });
                  setVoiceNotice(null);
                  setVoiceError(null);
                }}
                className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition active:scale-[0.99] ${
                  active
                    ? 'border-brand bg-brand-soft'
                    : 'border-line bg-surface hover:bg-subtle'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    active ? 'bg-brand text-brand-ink' : 'bg-subtle text-brand'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-semibold text-ink">
                    {opt.title}
                  </span>
                  <span className="text-xs text-ink-muted">{opt.subtitle}</span>
                </span>
              </button>
            );
          })}
        </div>

        {settings.ttsProvider === 'groq' && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="groq-voice"
              className="text-sm font-semibold text-ink"
            >
              Groq-Stimme (Orpheus)
            </label>
            <select
              id="groq-voice"
              value={settings.groqVoice}
              onChange={(e) =>
                onUpdateSettings({ groqVoice: e.target.value as GroqVoiceId })
              }
              className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-brand focus:outline-none"
            >
              {GROQ_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {settings.ttsProvider === 'gemini' && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="gemini-voice"
              className="text-sm font-semibold text-ink"
            >
              Gemini-Stimme
            </label>
            <select
              id="gemini-voice"
              value={settings.geminiVoice}
              onChange={(e) =>
                onUpdateSettings({
                  geminiVoice: e.target.value as GeminiVoiceId,
                })
              }
              className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-brand focus:outline-none"
            >
              {GEMINI_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {settings.ttsProvider === 'browser' && (
          <>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ink">
                Bevorzugter Akzent
              </span>
              <div className="grid grid-cols-2 gap-2">
                {accents.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={settings.preferredAccent === opt.id}
                    onClick={() =>
                      onUpdateSettings({
                        preferredAccent: opt.id,
                        selectedVoiceUri: '',
                      })
                    }
                    className={`h-11 rounded-xl border text-sm font-semibold transition active:scale-95 ${
                      settings.preferredAccent === opt.id
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-line bg-surface text-ink hover:bg-subtle'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="voice-select"
                className="text-sm font-semibold text-ink"
              >
                Englische Browser-Stimme
              </label>
              <select
                id="voice-select"
                value={settings.selectedVoiceUri}
                onChange={(e) =>
                  onUpdateSettings({ selectedVoiceUri: e.target.value })
                }
                disabled={!ttsSupported}
                className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-brand focus:outline-none disabled:opacity-50"
              >
                <option value="">Automatisch (beste englische Stimme)</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="speech-rate"
              className="text-sm font-semibold text-ink"
            >
              Sprechtempo
            </label>
            <span className="rounded-lg bg-subtle px-2 py-0.5 text-xs font-semibold tabular-nums text-ink">
              {settings.speechRate.toFixed(2).replace('.', ',')}×
            </span>
          </div>
          <input
            id="speech-rate"
            type="range"
            min={0.75}
            max={1.2}
            step={0.05}
            value={settings.speechRate}
            onChange={(e) =>
              onUpdateSettings({ speechRate: parseFloat(e.target.value) })
            }
            className="w-full cursor-pointer"
          />
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Etwas langsamer</span>
            <span>Normal</span>
            <span>Flotter</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleTestVoice}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-subtle text-sm font-semibold text-ink transition hover:bg-line/70 active:scale-95"
        >
          {testingVoice ? (
            <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4 text-brand" aria-hidden="true" />
          )}
          <span>Stimme testen</span>
        </button>

        {voiceNotice && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl bg-brand-soft px-3 py-2 text-xs text-ink"
          >
            <Info className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
            <span>{voiceNotice}</span>
          </p>
        )}

        {voiceError && (
          <p
            role="alert"
            className="flex items-center gap-2 rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{voiceError}</span>
          </p>
        )}

        <div className="flex flex-col gap-3 pt-1">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="text-sm text-ink">
              Antworten automatisch vorlesen
            </span>
            <input
              type="checkbox"
              checked={settings.autoSpeak}
              onChange={(e) =>
                onUpdateSettings({ autoSpeak: e.target.checked })
              }
              className="h-5 w-5 cursor-pointer"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="text-sm text-ink">
              Transkript standardmäßig anzeigen
            </span>
            <input
              type="checkbox"
              checked={settings.showTranscriptByDefault}
              onChange={(e) =>
                onUpdateSettings({ showTranscriptByDefault: e.target.checked })
              }
              className="h-5 w-5 cursor-pointer"
            />
          </label>
        </div>
      </section>

      {/* API Keys */}
      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-4 shadow-xs">
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-brand"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-base font-semibold text-ink">
              API-Schlüssel &amp; Datenschutz
            </h2>
            <p className="text-xs leading-relaxed text-ink-muted">
              Schlüssel werden niemals ins öffentliche GitHub-Repository hochgeladen.
            </p>
          </div>
        </div>

        {proxyActive && (
          <div className="flex items-start gap-2.5 rounded-xl border border-success/30 bg-success-soft p-3 text-xs leading-relaxed text-ink">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-success"
              aria-hidden="true"
            />
            <span>
              <strong>Sicherer Server-Proxy aktiv:</strong> Deine API-Schlüssel liegen geschützt auf dem Server. Optional kannst du unten eigene Schlüssel zum Überschreiben eintragen.
            </span>
          </div>
        )}

        {/* Gemini API Key */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="gemini-key"
              className="text-sm font-semibold text-ink"
            >
              Google Gemini API-Key {proxyActive ? '(optional)' : '(erforderlich)'}
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              Kostenlos holen
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="gemini-key"
              type={showGeminiKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={settings.geminiApiKey}
              onChange={(e) => {
                onUpdateSettings({ geminiApiKey: e.target.value });
                setGeminiTestResult(null);
              }}
              placeholder="AQ.... oder AIza..."
              className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowGeminiKey((v) => !v)}
              aria-label={
                showGeminiKey ? 'Gemini-Key verbergen' : 'Gemini-Key anzeigen'
              }
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-subtle text-ink transition active:scale-95"
            >
              {showGeminiKey ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleTestGemini}
              disabled={
                (!settings.geminiApiKey.trim() && !proxyActive) || testingGemini
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-soft px-3.5 text-xs font-semibold text-brand transition hover:opacity-90 disabled:opacity-45"
            >
              {testingGemini && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>Verbindung testen</span>
            </button>
            {geminiTestResult && (
              <span
                role="status"
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  geminiTestResult.ok ? 'text-success' : 'text-danger'
                }`}
              >
                {geminiTestResult.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {geminiTestResult.message}
              </span>
            )}
          </div>
        </div>

        {/* Gemini Model */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="gemini-model"
            className="text-sm font-semibold text-ink"
          >
            Gemini-Modell
          </label>
          <select
            id="gemini-model"
            value={settings.geminiModel}
            onChange={(e) => onUpdateSettings({ geminiModel: e.target.value })}
            className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-brand focus:outline-none"
          >
            {GEMINI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <hr className="border-line" />

        {/* Groq API Key */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="groq-key"
              className="text-sm font-semibold text-ink"
            >
              Groq API-Key (optional, Whisper &amp; Orpheus)
            </label>
            <a
              href="https://console.groq.com/keys"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              Kostenlos holen
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="groq-key"
              type={showGroqKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={settings.groqApiKey}
              onChange={(e) => onUpdateSettings({ groqApiKey: e.target.value })}
              placeholder="gsk_..."
              className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowGroqKey((v) => !v)}
              aria-label={
                showGroqKey ? 'Groq-Key verbergen' : 'Groq-Key anzeigen'
              }
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-subtle text-ink transition active:scale-95"
            >
              {showGroqKey ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">
            Ermöglicht <code className="rounded bg-subtle px-1 py-0.5 text-[11px]">whisper-large-v3-turbo</code> (Spracherkennung) und die schnelle <code className="rounded bg-subtle px-1 py-0.5 text-[11px]">orpheus-v1-english</code> KI-Stimme.
          </p>
        </div>
      </section>

      {/* Appearance */}
      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-xs">
        <h2 className="text-base font-semibold text-ink">Erscheinungsbild</h2>
        <div className="flex flex-col gap-2">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = themePreference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeTheme(opt.id)}
                className={`flex h-12 items-center gap-3 rounded-xl border px-4 text-left text-sm font-semibold transition active:scale-[0.99] ${
                  active
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-line bg-surface text-ink hover:bg-subtle'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Local data management */}
      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-xs">
        <h2 className="text-base font-semibold text-ink">Lokale Daten</h2>
        <p className="text-xs leading-relaxed text-ink-muted">
          Deine Merkliste bleibt beim Leeren des Verlaufs erhalten.
        </p>
        {!confirmClear ? (
          <button
            type="button"
            disabled={sessionCount === 0}
            onClick={() => setConfirmClear(true)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 bg-danger-soft text-sm font-semibold text-danger transition hover:opacity-90 disabled:opacity-45"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Gesprächsverlauf leeren ({sessionCount})</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClearHistory();
                setConfirmClear(false);
              }}
              className="flex h-11 flex-1 items-center justify-center rounded-xl bg-danger text-sm font-semibold text-white transition active:scale-95"
            >
              Wirklich löschen
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="flex h-11 flex-1 items-center justify-center rounded-xl border border-line bg-subtle text-sm font-semibold text-ink transition active:scale-95"
            >
              Abbrechen
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
