import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Home,
  Info,
  Keyboard,
  Loader2,
  Mic,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  ChatMessage,
  FeedbackResult,
  PracticeMode,
  SavedPhrase,
  Scenario,
} from '../types';
import { scoreToGermanGrade } from '../services/progress';
import { isPhraseSaved } from '../services/storage';
import {
  buildSpeakOptions,
  primeAudioPlayback,
  speakText,
} from '../services/tts';

interface FeedbackViewProps {
  scenario: Scenario;
  messages: ChatMessage[];
  practiceMode: PracticeMode;
  feedback: FeedbackResult | null;
  loading: boolean;
  error: string | null;
  savedPhrases: SavedPhrase[];
  settings: AppSettings;
  onSavePhrase: (entry: {
    phrase: string;
    insteadOf?: string;
    explanationDe: string;
    scenarioTitle: string;
    kind: 'natural' | 'correction';
  }) => void;
  onRetry: () => void;
  onPracticeAgain: () => void;
  onGoHome: () => void;
}

export function FeedbackView({
  scenario,
  messages,
  practiceMode,
  feedback,
  loading,
  error,
  savedPhrases,
  settings,
  onSavePhrase,
  onRetry,
  onPracticeAgain,
  onGoHome,
}: FeedbackViewProps) {
  const [showTranscript, setShowTranscript] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 6000);
  }, []);

  const speak = (text: string) => {
    primeAudioPlayback();
    speakText(text, buildSpeakOptions(settings, { onNotice: showNotice }));
  };

  const gradeMeta = feedback?.scores
    ? scoreToGermanGrade(feedback.scores.overall)
    : null;

  const isVoice = practiceMode === 'voice';

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col bg-surface">
      <header className="pt-safe sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-card/95 px-3 py-2.5 backdrop-blur">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Zur Startseite"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink transition hover:bg-subtle active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold text-ink">
            Dein Feedback
          </h1>
          <p className="truncate text-xs text-ink-muted">{scenario.title}</p>
        </div>
      </header>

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

      <main className="flex flex-1 flex-col gap-5 px-4 pt-5 pb-10">
        {loading && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-soft text-brand">
              <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold text-ink">
                Dein Gespräch wird ausgewertet...
              </h2>
              <p className="max-w-xs text-sm text-ink-muted">
                Ich schaue, was schon richtig gut klang und welche Formulierungen noch natürlicher wirken.
              </p>
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-danger/30 bg-danger-soft p-6 text-center">
            <AlertCircle className="h-10 w-10 text-danger" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold text-ink">
                Auswertung fehlgeschlagen
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">{error}</p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Erneut versuchen</span>
            </button>
          </div>
        )}

        {!loading && feedback && (
          <>
            {/* Score, Grade, CEFR & XP Card */}
            {feedback.scores && gradeMeta && (
              <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-brand text-brand-ink">
                      <span className="text-xl font-bold leading-none">
                        {gradeMeta.grade}
                      </span>
                      <span className="mt-0.5 text-[10px] font-semibold opacity-90">
                        {feedback.scores.overall} Pkt.
                      </span>
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted">
                        {isVoice ? (
                          <Mic className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                        ) : (
                          <Keyboard className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                        )}
                        {isVoice ? 'Sprach-Bewertung' : 'Text-Bewertung'}
                      </span>
                      <span className="text-base font-bold text-ink">
                        {gradeMeta.label}
                      </span>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        {feedback.estimatedCefr && (
                          <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand">
                            Niveau {feedback.estimatedCefr}
                          </span>
                        )}
                        {typeof feedback.xpEarned === 'number' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent">
                            <Award className="h-3 w-3" aria-hidden="true" />+
                            {feedback.xpEarned} XP
                          </span>
                        )}
                        {typeof feedback.missionsTotal === 'number' &&
                          feedback.missionsTotal > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-bold text-success">
                              <Target className="h-3 w-3" aria-hidden="true" />
                              Ziele {feedback.missionsCompleted ?? 0}/
                              {feedback.missionsTotal}
                              {feedback.missionBonusXp
                                ? ` (+${feedback.missionBonusXp} Bonus)`
                                : ''}
                            </span>
                          )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  {[
                    {
                      label: 'Natürlichkeit',
                      value: feedback.scores.naturalness,
                    },
                    {
                      label: 'Grammatik & Wortwahl',
                      value: feedback.scores.grammarVocab,
                    },
                    {
                      label: isVoice ? 'Gesprächsfluss' : 'Ausdruck & Klarheit',
                      value: feedback.scores.fluency,
                    },
                  ].map((row) => (
                    <div key={row.label} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ink-muted">
                          {row.label}
                        </span>
                        <span className="font-bold tabular-nums text-ink">
                          {row.value}/100
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                        <div
                          className="h-full rounded-full bg-brand transition-all duration-500"
                          style={{ width: `${row.value}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Summary banner */}
            <section className="rounded-2xl border border-brand/25 bg-brand-soft p-5">
              <div className="mb-2 flex items-center gap-2 text-brand">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
                <span className="text-sm font-semibold uppercase tracking-wide">
                  Zusammenfassung
                </span>
              </div>
              <p className="text-base leading-relaxed text-ink">
                {feedback.summary}
              </p>
            </section>

            {/* 1. Strengths */}
            {feedback.strengths.length > 0 && (
              <section className="flex flex-col gap-3">
                <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
                  <CheckCircle2
                    className="h-5 w-5 text-success"
                    aria-hidden="true"
                  />
                  <span>Was richtig gut lief</span>
                </h2>
                <ul className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-4 shadow-xs">
                  {feedback.strengths.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 text-base leading-snug text-ink"
                    >
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-success" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* 2. More natural phrases */}
            {feedback.naturalPhrases.length > 0 && (
              <section className="flex flex-col gap-3">
                <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
                  <Sparkles className="h-5 w-5 text-brand" aria-hidden="true" />
                  <span>Noch natürlicher klingen</span>
                </h2>
                <div className="flex flex-col gap-3">
                  {feedback.naturalPhrases.map((item, idx) => {
                    const saved = isPhraseSaved(savedPhrases, item.sayRather);
                    return (
                      <article
                        key={idx}
                        className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-xs"
                      >
                        <div className="flex flex-col gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
                            <span>Statt:</span>
                            <span className="line-through decoration-ink-muted/70">
                              „{item.insteadOf}“
                            </span>
                          </div>
                          <div className="flex items-start gap-2">
                            <ArrowRight
                              className="mt-1 h-4 w-4 shrink-0 text-brand"
                              aria-hidden="true"
                            />
                            <p className="text-lg font-semibold leading-snug text-ink">
                              „{item.sayRather}“
                            </p>
                          </div>
                        </div>

                        <p className="text-sm leading-relaxed text-ink-muted">
                          {item.explanationDe}
                        </p>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => speak(item.sayRather)}
                            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-subtle px-3.5 text-sm font-medium text-ink transition hover:bg-line/70 active:scale-95"
                          >
                            <Volume2
                              className="h-4 w-4 text-brand"
                              aria-hidden="true"
                            />
                            <span>Anhören</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onSavePhrase({
                                phrase: item.sayRather,
                                insteadOf: item.insteadOf,
                                explanationDe: item.explanationDe,
                                scenarioTitle: scenario.title,
                                kind: 'natural',
                              })
                            }
                            disabled={saved}
                            className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition active:scale-95 ${
                              saved
                                ? 'bg-success-soft text-success'
                                : 'bg-brand-soft text-brand hover:opacity-90'
                            }`}
                          >
                            {saved ? (
                              <>
                                <BookmarkCheck
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>Gemerkt</span>
                              </>
                            ) : (
                              <>
                                <Bookmark
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>Merken</span>
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 3. Grammar & word choice corrections */}
            <section className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
                <Wrench className="h-5 w-5 text-accent" aria-hidden="true" />
                <span>Grammatik &amp; Wortwahl</span>
              </h2>
              {feedback.corrections.length === 0 ? (
                <div className="rounded-2xl border border-line bg-card p-4 text-sm leading-relaxed text-ink-muted">
                  Super – in diesem Gespräch gab es keine größeren Grammatik- oder Wortwahlfehler!
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {feedback.corrections.map((item, idx) => {
                    const saved = isPhraseSaved(savedPhrases, item.corrected);
                    return (
                      <article
                        key={idx}
                        className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-xs"
                      >
                        <div className="flex flex-col gap-1.5">
                          <div className="text-sm text-ink-muted">
                            {isVoice ? 'Du hast gesagt: ' : 'Du hast geschrieben: '}
                            <span className="line-through decoration-danger/70">
                              „{item.original}“
                            </span>
                          </div>
                          <div className="flex items-start gap-2">
                            <ArrowRight
                              className="mt-1 h-4 w-4 shrink-0 text-accent"
                              aria-hidden="true"
                            />
                            <p className="text-base font-semibold leading-snug text-ink">
                              „{item.corrected}“
                            </p>
                          </div>
                        </div>

                        <p className="text-sm leading-relaxed text-ink-muted">
                          {item.explanationDe}
                        </p>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => speak(item.corrected)}
                            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-subtle px-3.5 text-sm font-medium text-ink transition hover:bg-line/70 active:scale-95"
                          >
                            <Volume2
                              className="h-4 w-4 text-brand"
                              aria-hidden="true"
                            />
                            <span>Anhören</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onSavePhrase({
                                phrase: item.corrected,
                                insteadOf: item.original,
                                explanationDe: item.explanationDe,
                                scenarioTitle: scenario.title,
                                kind: 'correction',
                              })
                            }
                            disabled={saved}
                            className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition active:scale-95 ${
                              saved
                                ? 'bg-success-soft text-success'
                                : 'bg-brand-soft text-brand hover:opacity-90'
                            }`}
                          >
                            {saved ? (
                              <>
                                <BookmarkCheck
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>Gemerkt</span>
                              </>
                            ) : (
                              <>
                                <Bookmark
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>Merken</span>
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {/* Collapsible transcript */}
        <section className="rounded-2xl border border-line bg-card shadow-xs">
          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            aria-expanded={showTranscript}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-semibold text-ink"
          >
            <span>Gesprächsverlauf anzeigen ({messages.length} Nachrichten)</span>
            {showTranscript ? (
              <ChevronUp className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            )}
          </button>
          {showTranscript && (
            <div className="flex flex-col gap-2.5 border-t border-line px-4 py-3.5">
              {messages.map((m) => (
                <div key={m.id} className="text-sm leading-relaxed">
                  <span className="font-semibold text-brand">
                    {m.role === 'assistant' ? 'Coach: ' : 'Du: '}
                  </span>
                  <span className="text-ink">{m.text}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom Actions */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onPracticeAgain}
            className="flex h-13 items-center justify-center gap-2 rounded-2xl border border-line bg-card text-sm font-semibold text-ink shadow-xs transition hover:border-brand/50 active:scale-95"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Nochmal üben</span>
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-brand text-sm font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Startseite</span>
          </button>
        </div>
      </main>
    </div>
  );
}
