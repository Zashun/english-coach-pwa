import { useState } from 'react';
import {
  Award,
  Bookmark,
  Calendar,
  Car,
  Check,
  ChevronRight,
  Clock,
  Cloud,
  Coffee,
  Copy,
  HeartPulse,
  Hotel,
  KeyRound,
  Keyboard,
  Lock,
  MapPin,
  MessageCircle,
  Mic,
  Pencil,
  Plane,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
  Utensils,
} from 'lucide-react';
import { SCENARIOS, UPCOMING_SCENARIOS } from '../data/scenarios';
import { isProxyConfigured } from '../services/proxy';
import type { SyncStatus } from '../services/sync';
import type {
  PracticeMode,
  ProgressStats,
  Scenario,
  ScenarioCategory,
  ScenarioIconId,
  UsageSummary,
} from '../types';

interface HomeViewProps {
  hasGeminiKey: boolean;
  phraseCount: number;
  customScenarios: Scenario[];
  practiceMode: PracticeMode;
  progress: ProgressStats;
  usage: UsageSummary;
  syncCode: string;
  syncStatus: SyncStatus;
  onChangePracticeMode: (mode: PracticeMode) => void;
  onSelectScenario: (scenario: Scenario) => void;
  onOpenCreateScenario: () => void;
  onEditCustomScenario: (scenario: Scenario) => void;
  onDeleteCustomScenario: (id: string) => void;
  onOpenSettings: () => void;
  onOpenPhrasebook: () => void;
}

const CATEGORIES: Array<'Alle' | ScenarioCategory> = [
  'Alle',
  'Alltag',
  'Reisen',
  'Service',
  'Soziales',
  'Eigene',
];

function ScenarioIcon({
  icon,
  muted = false,
}: {
  icon: ScenarioIconId;
  muted?: boolean;
}) {
  const cls = muted ? 'h-5 w-5 text-ink-muted' : 'h-6 w-6 text-brand';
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
    case 'plane':
      return <Plane className={cls} aria-hidden="true" />;
    case 'heart':
      return <HeartPulse className={cls} aria-hidden="true" />;
    case 'map':
      return <MapPin className={cls} aria-hidden="true" />;
    case 'users':
      return <Users className={cls} aria-hidden="true" />;
    case 'calendar':
      return <Calendar className={cls} aria-hidden="true" />;
    case 'car':
      return <Car className={cls} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={cls} aria-hidden="true" />;
  }
}

export function HomeView({
  hasGeminiKey,
  phraseCount,
  customScenarios,
  practiceMode,
  progress,
  usage,
  syncCode,
  syncStatus,
  onChangePracticeMode,
  onSelectScenario,
  onOpenCreateScenario,
  onEditCustomScenario,
  onDeleteCustomScenario,
  onOpenSettings,
  onOpenPhrasebook,
}: HomeViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    'Alle' | ScenarioCategory
  >('Alle');
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopySyncCode = () => {
    void navigator.clipboard?.writeText(syncCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const proxyActive = isProxyConfigured();
  const isReady = hasGeminiKey || proxyActive;

  const allScenarios = [...customScenarios, ...SCENARIOS];
  const filteredScenarios =
    selectedCategory === 'Alle'
      ? allScenarios
      : allScenarios.filter((s) => s.category === selectedCategory);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-5 pb-28">
      {/* Header */}
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-brand">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold tracking-wide uppercase">
              English Coach
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Alltags-Englisch üben
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenPhrasebook}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-card px-3.5 text-xs font-semibold text-ink shadow-xs transition active:scale-95"
        >
          <Bookmark className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          <span>{phraseCount} gemerkt</span>
        </button>
      </header>

      {!isReady && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-start gap-3 rounded-2xl border border-accent/40 bg-accent-soft p-4 text-left transition active:scale-[0.99]"
        >
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold text-ink">
              Kurze Einrichtung nötig
            </span>
            <span className="text-xs leading-snug text-ink-muted">
              Trage einmalig deinen kostenlosen Gemini-Schlüssel in den Einstellungen ein.
            </span>
          </span>
        </button>
      )}

      {/* Progress / Level / Combined Grade Card */}
      <section
        aria-label="Dein Lernstand"
        className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-xs"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Award className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <span className="text-xs font-medium text-ink-muted">
                Level {progress.level} · {progress.levelTitle}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-ink">
                  {progress.combinedGrade
                    ? `Note ${progress.combinedGrade}`
                    : 'Starte dein 1. Gespräch'}
                </span>
                {progress.estimatedCefr && (
                  <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-brand-ink">
                    {progress.estimatedCefr}
                  </span>
                )}
              </div>
              {progress.combinedScore !== null && (
                <span className="text-xs text-ink-muted">
                  Gesamt: {progress.combinedScore}/100 Pkt. ·{' '}
                  {progress.combinedGradeLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* XP Level Bar */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px] font-medium text-ink-muted">
            <span>{progress.totalXp} XP gesammelt</span>
            <span>
              Nächstes Level ab {progress.nextLevelXp} XP
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
            <div
              className="h-full rounded-full bg-brand transition-all duration-300"
              style={{ width: `${progress.levelProgressPct}%` }}
            />
          </div>
        </div>

        {/* Differentiated Voice vs Text Scores */}
        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <div className="flex flex-col gap-0.5 rounded-xl bg-subtle/80 px-3 py-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
              <Mic className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              Sprechen
            </span>
            <span className="text-sm font-bold text-ink">
              {progress.voice.avgScore !== null
                ? `${progress.voice.germanGrade} (${progress.voice.avgScore} Pkt.)`
                : 'Noch offen'}
            </span>
            <span className="text-[11px] text-ink-muted">
              {progress.voice.count}{' '}
              {progress.voice.count === 1 ? 'Übung' : 'Übungen'}
            </span>
          </div>

          <div className="flex flex-col gap-0.5 rounded-xl bg-subtle/80 px-3 py-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
              <Keyboard className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              Schreiben
            </span>
            <span className="text-sm font-bold text-ink">
              {progress.text.avgScore !== null
                ? `${progress.text.germanGrade} (${progress.text.avgScore} Pkt.)`
                : 'Noch offen'}
            </span>
            <span className="text-[11px] text-ink-muted">
              {progress.text.count}{' '}
              {progress.text.count === 1 ? 'Übung' : 'Übungen'}
            </span>
          </div>
        </div>

        {/* Always-visible Sync Code bar */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-line/80 bg-surface px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Cloud className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
            <div className="flex min-w-0 flex-col">
              <span className="text-[10px] font-medium text-ink-muted">
                Sync-Code ·{' '}
                {syncStatus === 'syncing'
                  ? 'sichert...'
                  : syncStatus === 'synced'
                    ? 'in Cloud gesichert'
                    : syncStatus === 'error'
                      ? 'lokal gespeichert'
                      : 'bereit'}
              </span>
              <span className="truncate font-mono text-xs font-bold tracking-wide text-ink">
                {syncCode}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopySyncCode}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-brand-soft px-2.5 text-[11px] font-semibold text-brand transition active:scale-95"
          >
            {copiedCode ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kopiert</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kopieren</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Daily Usage Limit & Remaining Time Card */}
      <section
        aria-label="Heutige Nutzung und Restdauer"
        className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
            Heute geübt: {usage.practicedMinutesToday} Min.
          </span>
          <span className="text-xs font-semibold text-brand">
            KI-Stimme übrig: ~{usage.totalRemainingAiMin} Min.
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-[11px]">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-ink-muted">
              <span>Groq Stimme</span>
              <span className="font-semibold text-ink">
                ~{usage.groqRemainingMin} Min.
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className={`h-full rounded-full transition-all ${
                  usage.groqUsedPct >= 90 ? 'bg-accent' : 'bg-brand'
                }`}
                style={{ width: `${usage.groqUsedPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-ink-muted">
              <span>Gemini Stimme</span>
              <span className="font-semibold text-ink">
                ~{usage.geminiRemainingMin} Min.
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className={`h-full rounded-full transition-all ${
                  usage.geminiUsedPct >= 90 ? 'bg-accent' : 'bg-brand'
                }`}
                style={{ width: `${usage.geminiUsedPct}%` }}
              />
            </div>
          </div>
        </div>

        <p className="text-[11px] text-ink-muted">
          Aktiv: {usage.activeProviderLabel} · Geschätzte Werte (Tages-Reset um 0 Uhr) · Schreiben unbegrenzt
        </p>
      </section>

      {/* Start Mode Toggle: Voice vs Text */}
      <div
        role="tablist"
        aria-label="Übungsmodus wählen"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-line bg-subtle p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={practiceMode === 'voice'}
          onClick={() => onChangePracticeMode('voice')}
          className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${
            practiceMode === 'voice'
              ? 'bg-card text-ink shadow-xs'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Mic className="h-4 w-4 text-brand" aria-hidden="true" />
          <span>Sprechen</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={practiceMode === 'text'}
          onClick={() => onChangePracticeMode('text')}
          className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${
            practiceMode === 'text'
              ? 'bg-card text-ink shadow-xs'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Keyboard className="h-4 w-4 text-brand" aria-hidden="true" />
          <span>Schreiben</span>
        </button>
      </div>

      {/* Scenarios Header + Create Custom Button */}
      <section className="flex flex-col gap-3" aria-labelledby="scenarios-heading">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 id="scenarios-heading" className="text-lg font-semibold text-ink">
            Szenario wählen
          </h2>
          <button
            type="button"
            onClick={onOpenCreateScenario}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-brand-soft px-3.5 text-xs font-semibold text-brand transition hover:opacity-90 active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Eigenes</span>
          </button>
        </div>

        {/* Category Filter Pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            if (cat === 'Eigene' && customScenarios.length === 0) return null;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={`h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition active:scale-95 ${
                  active
                    ? 'border-brand bg-brand text-brand-ink'
                    : 'border-line bg-card text-ink-muted hover:text-ink'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Scenario Cards */}
        <ul className="flex flex-col gap-2.5">
          {filteredScenarios.map((scenario) => (
            <li key={scenario.id} className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectScenario(scenario)}
                className="group flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl border border-line bg-card p-3.5 text-left shadow-xs transition hover:border-brand/50 hover:shadow-sm active:scale-[0.99]"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft">
                  <ScenarioIcon icon={scenario.icon} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-base font-semibold text-ink">
                      {scenario.title}
                    </span>
                    <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                      {scenario.level}
                    </span>
                  </span>
                  <span className="line-clamp-2 text-xs leading-snug text-ink-muted">
                    {scenario.description}
                  </span>
                </span>
                <ChevronRight
                  className="h-5 w-5 shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-brand"
                  aria-hidden="true"
                />
              </button>

              {scenario.isCustom && (
                <div className="flex shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => onEditCustomScenario(scenario)}
                    aria-label={`${scenario.title} bearbeiten`}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card text-ink-muted transition hover:text-brand"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomScenario(scenario.id)}
                    aria-label={`${scenario.title} löschen`}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card text-ink-muted transition hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Upcoming Higher-Level Scenarios Preview */}
      {selectedCategory === 'Alle' && (
        <section
          aria-labelledby="upcoming-heading"
          className="mt-2 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between px-0.5">
            <h2
              id="upcoming-heading"
              className="flex items-center gap-1.5 text-sm font-semibold text-ink-muted"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Höhere Level – Vorschau
            </h2>
            <span className="text-[11px] font-medium text-ink-muted">
              Demnächst freischaltbar
            </span>
          </div>

          <ul className="flex flex-col gap-2">
            {UPCOMING_SCENARIOS.map((scenario) => (
              <li
                key={scenario.id}
                className="flex items-center gap-3.5 rounded-2xl border border-dashed border-line bg-card/60 p-3.5 opacity-75"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-subtle">
                  <ScenarioIcon icon={scenario.icon} muted />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-ink">
                      {scenario.title}
                    </span>
                    <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                      {scenario.level}
                    </span>
                  </div>
                  <p className="truncate text-xs text-ink-muted">
                    {scenario.description}
                  </p>
                </div>
                <span className="shrink-0 rounded-xl bg-subtle px-2.5 py-1 text-[11px] font-semibold text-ink-muted">
                  Ab Lv. {scenario.requiredLevel}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
