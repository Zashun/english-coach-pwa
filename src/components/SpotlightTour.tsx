import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';

export interface TourStep {
  target?: string;
  title: string;
  body: string;
}

interface SpotlightTourProps {
  steps: TourStep[];
  onComplete: () => void;
  onSkip: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function SpotlightTour({
  steps,
  onComplete,
  onSkip,
}: SpotlightTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  const step = steps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSkip]);

  useEffect(() => {
    if (!step?.target) {
      setRect(null);
      return;
    }

    const selector = `[data-tour="${step.target}"]`;
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) {
      setRect(null);
      return;
    }

    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setRect(null);
        return;
      }
      const pad = 6;
      setRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: r.height + pad * 2,
      });
    };

    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    measure();
    const t1 = window.setTimeout(measure, 160);
    const t2 = window.setTimeout(measure, 380);

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step?.target, stepIndex]);

  if (!step) return null;

  const viewportHeight =
    typeof window !== 'undefined' ? window.innerHeight : 760;

  // Decide whether card sits cleanly below or above the spotlight
  let cardPositionClass = 'inset-x-4 top-1/2 -translate-y-1/2';
  if (rect) {
    const targetCenter = rect.top + rect.height / 2;
    const spaceBelow = viewportHeight - (rect.top + rect.height);
    const spaceAbove = rect.top;

    if (spaceBelow >= 220 || (targetCenter < viewportHeight * 0.45 && spaceBelow >= spaceAbove)) {
      cardPositionClass = 'inset-x-4 bottom-6';
    } else {
      cardPositionClass = 'inset-x-4 top-6';
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-step-title"
      className="fixed inset-0 z-50"
    >
      {/* Dimmed backdrop (when no spotlight rect is active) */}
      {!rect && (
        <div
          className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px]"
          onClick={onSkip}
        />
      )}

      {/* Spotlight cutout frame */}
      {rect && (
        <>
          {/* Clickable blocker behind card */}
          <div className="fixed inset-0" onClick={onSkip} />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed rounded-2xl border-2 border-brand transition-all duration-300"
            style={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
              boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.65)',
            }}
          />
        </>
      )}

      {/* Explanation Card */}
      <div
        className={`pb-safe pt-safe fixed z-10 mx-auto max-w-md ${cardPositionClass}`}
      >
        <div className="flex flex-col gap-3.5 rounded-3xl border border-line bg-card p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-brand">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold">
                Schritt {stepIndex + 1} von {steps.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Einführung überspringen"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <h2
              id="tour-step-title"
              className="text-lg font-bold leading-snug text-ink"
            >
              {step.title}
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              {step.body}
            </p>
          </div>

          {/* Progress dots */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {steps.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-5 bg-brand'
                    : idx < stepIndex
                      ? 'w-2 bg-brand/50'
                      : 'w-2 bg-subtle'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onSkip}
              className="h-10 rounded-xl px-2.5 text-xs font-semibold text-ink-muted transition hover:bg-subtle hover:text-ink"
            >
              Überspringen
            </button>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-line bg-subtle px-3 text-xs font-semibold text-ink transition active:scale-95"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Zurück</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  isLast
                    ? onComplete()
                    : setStepIndex((i) => Math.min(steps.length - 1, i + 1))
                }
                className="inline-flex h-10 items-center gap-1 rounded-xl bg-brand px-4 text-xs font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95"
              >
                <span>{isLast ? 'Alles klar!' : 'Weiter'}</span>
                {!isLast && <ChevronRight className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
