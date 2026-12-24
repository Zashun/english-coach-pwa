import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Sparkles, Trophy, Unlock } from 'lucide-react';
import type { Scenario } from '../types';
import { SpotlightTour, type TourStep } from './SpotlightTour';

export interface XpCelebrationData {
  xpEarned: number;
  fromXp: number;
  toXp: number;
  fromLevel: number;
  toLevel: number;
  toLevelTitle: string;
  unlockedScenarios: Scenario[];
}

interface XpCelebrationOverlayProps {
  data: XpCelebrationData;
  onDisplayXpChange: (xp: number | null) => void;
  onBarPulse: () => void;
  onDone: () => void;
}

interface XpChip {
  id: number;
  amount: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  delayMs: number;
}

const CONFETTI_PIECES = [
  { left: '10%', color: 'bg-brand', delay: '0s', size: 'h-2.5 w-2.5' },
  { left: '22%', color: 'bg-accent', delay: '0.35s', size: 'h-2 w-3' },
  { left: '36%', color: 'bg-success', delay: '0.7s', size: 'h-2.5 w-2.5' },
  { left: '50%', color: 'bg-brand', delay: '0.15s', size: 'h-3 w-2' },
  { left: '64%', color: 'bg-accent', delay: '0.5s', size: 'h-2.5 w-2.5' },
  { left: '78%', color: 'bg-success', delay: '0.85s', size: 'h-2 w-3' },
  { left: '89%', color: 'bg-brand', delay: '0.25s', size: 'h-2.5 w-2.5' },
];

function splitIntoChips(totalXp: number): number[] {
  const safe = Math.max(1, Math.round(totalXp));
  if (safe <= 15) return [safe];
  const count = safe >= 75 ? 6 : safe >= 40 ? 5 : 4;
  const base = Math.floor(safe / count);
  const remainder = safe - base * count;
  return Array.from({ length: count }, (_, idx) =>
    idx === count - 1 ? base + remainder : base,
  );
}

export function XpCelebrationOverlay({
  data,
  onDisplayXpChange,
  onBarPulse,
  onDone,
}: XpCelebrationOverlayProps) {
  const leveledUp = data.toLevel > data.fromLevel;
  const [phase, setPhase] = useState<'flying' | 'levelup' | 'unlock-spotlight'>(
    'flying',
  );
  const [chips, setChips] = useState<XpChip[]>([]);

  const unlockSteps = useMemo<TourStep[]>(
    () =>
      data.unlockedScenarios.map((scenario) => ({
        target: `unlocked-${scenario.id}`,
        title: `Neu freigeschaltet: ${scenario.title}!`,
        body: `Herzlichen Glückwunsch zu Level ${data.toLevel}! Du kannst dieses anspruchsvolle Szenario (${scenario.level}) ab sofort sprechen oder schreiben.`,
      })),
    [data.toLevel, data.unlockedScenarios],
  );

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      onDisplayXpChange(null);
      if (leveledUp) {
        setPhase('levelup');
      } else {
        onDone();
      }
      return;
    }

    const barEl = document.querySelector<HTMLElement>('[data-tour="xp-bar"]');
    barEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });

    onDisplayXpChange(data.fromXp);

    const timers: number[] = [];

    const startTimer = window.setTimeout(() => {
      const targetRect = document
        .querySelector<HTMLElement>('[data-tour="xp-bar"]')
        ?.getBoundingClientRect();

      const targetX = targetRect
        ? targetRect.left + targetRect.width * 0.65
        : window.innerWidth / 2;
      const targetY = targetRect
        ? targetRect.top + targetRect.height / 2
        : 160;

      const amounts = splitIntoChips(data.xpEarned);
      const baseStartX = window.innerWidth / 2;
      const baseStartY = Math.min(window.innerHeight - 130, targetY + 260);

      const generated: XpChip[] = amounts.map((amount, idx) => {
        const spread = (idx - (amounts.length - 1) / 2) * 34;
        const startX = baseStartX + spread;
        const startY = baseStartY + (idx % 2 === 0 ? 0 : 18);
        return {
          id: idx,
          amount,
          startX,
          startY,
          dx: targetX - startX,
          dy: targetY - startY,
          delayMs: idx * 170,
        };
      });

      setChips(generated);

      let runningXp = data.fromXp;
      generated.forEach((chip) => {
        const impactAt = chip.delayMs + 640;
        const t = window.setTimeout(() => {
          runningXp = Math.min(data.toXp, runningXp + chip.amount);
          onDisplayXpChange(runningXp);
          onBarPulse();
        }, impactAt);
        timers.push(t);
      });

      const finishAt = (generated.length - 1) * 170 + 1020;
      const finishTimer = window.setTimeout(() => {
        onDisplayXpChange(null);
        setChips([]);
        if (leveledUp) {
          setPhase('levelup');
        } else {
          onDone();
        }
      }, finishAt);
      timers.push(finishTimer);
    }, 220);

    timers.push(startTimer);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      onDisplayXpChange(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'flying') {
    if (chips.length === 0) return null;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
      >
        {chips.map((chip) => (
          <span
            key={chip.id}
            className="animate-xp-fly fixed inline-flex items-center gap-1 rounded-full border border-accent/40 bg-brand px-3 py-1 text-xs font-extrabold text-brand-ink shadow-lg"
            style={
              {
                left: `${chip.startX}px`,
                top: `${chip.startY}px`,
                animationDelay: `${chip.delayMs}ms`,
                opacity: 0,
                '--dx': `${chip.dx}px`,
                '--dy': `${chip.dy}px`,
              } as CSSProperties
            }
          >
            <Sparkles className="h-3 w-3" />+{chip.amount} XP
          </span>
        ))}
      </div>
    );
  }

  if (phase === 'levelup') {
    const hasUnlocks = data.unlockedScenarios.length > 0;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="levelup-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      >
        <div className="animate-pop-in relative w-full max-w-sm overflow-hidden rounded-3xl border border-brand/30 bg-card p-6 text-center shadow-2xl">
          {/* Gentle falling confetti */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            {CONFETTI_PIECES.map((c, idx) => (
              <span
                key={idx}
                className={`animate-confetti-fall absolute top-0 rounded-full opacity-80 ${c.color} ${c.size}`}
                style={{ left: c.left, animationDelay: c.delay }}
              />
            ))}
          </div>

          <div className="relative z-10 flex flex-col items-center gap-4">
            <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand to-accent text-white shadow-lg">
              <Trophy className="h-10 w-10" aria-hidden="true" />
            </span>

            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold tracking-wider text-brand uppercase">
                Level-Aufstieg!
              </span>
              <h2
                id="levelup-title"
                className="text-2xl font-extrabold text-ink"
              >
                Herzlichen Glückwunsch!
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                Du bist auf{' '}
                <strong className="text-ink">
                  Level {data.toLevel} · {data.toLevelTitle}
                </strong>{' '}
                aufgestiegen – weiter so!
              </p>
            </div>

            {hasUnlocks && (
              <div className="flex w-full flex-col gap-1.5 rounded-2xl border border-accent/35 bg-accent-soft/80 p-3.5 text-left">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-accent">
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  Neu freigeschaltet:
                </span>
                {data.unlockedScenarios.map((s) => (
                  <p key={s.id} className="text-sm font-semibold text-ink">
                    • {s.title} ({s.level})
                  </p>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                hasUnlocks ? setPhase('unlock-spotlight') : onDone()
              }
              className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-sm font-bold text-brand-ink shadow-md transition hover:bg-brand-hover active:scale-95"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>
                {hasUnlocks ? 'Neues Szenario ansehen' : 'Weiter so!'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <SpotlightTour
      steps={unlockSteps}
      onComplete={onDone}
      onSkip={onDone}
    />
  );
}
