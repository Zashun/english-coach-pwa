import {
  Bookmark,
  ChevronRight,
  Coffee,
  Hotel,
  KeyRound,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { SCENARIOS } from '../data/scenarios';
import { isProxyConfigured } from '../services/proxy';
import type { Scenario } from '../types';

interface HomeViewProps {
  hasGeminiKey: boolean;
  hasGroqKey: boolean;
  sessionCount: number;
  phraseCount: number;
  onSelectScenario: (scenario: Scenario) => void;
  onOpenSettings: () => void;
  onOpenPhrasebook: () => void;
}

function ScenarioIcon({ icon }: { icon: Scenario['icon'] }) {
  const cls = 'h-6 w-6 text-brand';
  switch (icon) {
    case 'coffee':
      return <Coffee className={cls} aria-hidden="true" />;
    case 'hotel':
      return <Hotel className={cls} aria-hidden="true" />;
    case 'utensils':
      return <Utensils className={cls} aria-hidden="true" />;
    case 'shopping':
      return <ShoppingBag className={cls} aria-hidden="true" />;
    case 'message':
      return <MessageCircle className={cls} aria-hidden="true" />;
  }
}

export function HomeView({
  hasGeminiKey,
  hasGroqKey,
  sessionCount,
  phraseCount,
  onSelectScenario,
  onOpenSettings,
  onOpenPhrasebook,
}: HomeViewProps) {
  const proxyActive = isProxyConfigured();
  const isReady = hasGeminiKey || proxyActive;
  const usesGroqStt = hasGroqKey || proxyActive;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 pt-6 pb-28">
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2 text-brand">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
          <span className="text-sm font-semibold tracking-wide uppercase">
            English Coach
          </span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">
          Alltags-Englisch sprechen
        </h1>
        <p className="text-base leading-relaxed text-ink-muted">
          Wähle eine Alltagssituation und sprich einfach frei drauflos – Feedback bekommst du entspannt danach auf Deutsch.
        </p>
      </header>

      {!isReady && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-start gap-3.5 rounded-2xl border border-accent/40 bg-accent-soft p-4 text-left transition active:scale-[0.99]"
        >
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-base font-semibold text-ink">
              Kurze Einrichtung nötig
            </span>
            <span className="text-sm leading-snug text-ink-muted">
              Trage einmalig deinen kostenlosen Google-Gemini-Schlüssel ein, damit die KI antworten kann.
            </span>
            <span className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-accent">
              Zu den Einstellungen
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </span>
        </button>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-0.5 rounded-2xl border border-line bg-card p-4 shadow-xs">
          <span className="text-2xl font-bold text-ink">{sessionCount}</span>
          <span className="text-sm text-ink-muted">Gespräche geübt</span>
        </div>
        <button
          type="button"
          onClick={onOpenPhrasebook}
          className="flex flex-col items-start gap-0.5 rounded-2xl border border-line bg-card p-4 text-left shadow-xs transition hover:border-brand/50 active:scale-[0.99]"
        >
          <span className="flex w-full items-center justify-between">
            <span className="text-2xl font-bold text-ink">{phraseCount}</span>
            <Bookmark className="h-4 w-4 text-brand" aria-hidden="true" />
          </span>
          <span className="text-sm text-ink-muted">Gemerkt</span>
        </button>
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="scenarios-heading">
        <div className="flex items-center justify-between px-0.5">
          <h2 id="scenarios-heading" className="text-lg font-semibold text-ink">
            Szenario wählen
          </h2>
          <span className="text-xs font-medium text-ink-muted">
            {usesGroqStt ? 'Groq Whisper · KI-Stimme' : 'Mikrofon: Browser'}
          </span>
        </div>

        <ul className="flex flex-col gap-3">
          {SCENARIOS.map((scenario) => (
            <li key={scenario.id}>
              <button
                type="button"
                onClick={() => onSelectScenario(scenario)}
                className="group flex w-full items-center gap-4 rounded-2xl border border-line bg-card p-4 text-left shadow-xs transition hover:border-brand/50 hover:shadow-sm active:scale-[0.99]"
              >
                <span className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-brand-soft">
                  <ScenarioIcon icon={scenario.icon} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-base font-semibold text-ink">
                      {scenario.title}
                    </span>
                    <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-ink-muted">
                      {scenario.level}
                    </span>
                  </span>
                  <span className="text-sm leading-snug text-ink-muted">
                    {scenario.description}
                  </span>
                </span>
                <ChevronRight
                  className="h-5 w-5 shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-brand"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
