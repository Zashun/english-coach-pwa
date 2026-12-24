import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronRight,
  Clock,
  Info,
  Keyboard,
  Mic,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { AppSettings, SavedPhrase, SessionRecord } from '../types';
import { scoreToGermanGrade } from '../services/progress';
import { PhraseSprintModal } from './PhraseSprintModal';
import {
  buildSpeakOptions,
  primeAudioPlayback,
  speakText,
} from '../services/tts';

interface PhrasebookViewProps {
  phrases: SavedPhrase[];
  sessions: SessionRecord[];
  settings: AppSettings;
  onToggleMastered: (id: string) => void;
  onDeletePhrase: (id: string) => void;
  onAwardBonusXp: (xp: number) => void;
  onOpenSession: (session: SessionRecord) => void;
  onDeleteSession: (id: string) => void;
}

function formatDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('de-DE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function PhrasebookView({
  phrases,
  sessions,
  settings,
  onToggleMastered,
  onDeletePhrase,
  onAwardBonusXp,
  onOpenSession,
  onDeleteSession,
}: PhrasebookViewProps) {
  const [section, setSection] = useState<'phrases' | 'history'>('phrases');
  const [sprintOpen, setSprintOpen] = useState(false);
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

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 pt-6 pb-28">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Merkliste &amp; Verlauf
        </h1>
        <p className="text-sm text-ink-muted">
          Alles bleibt privat und offline auf diesem Gerät gespeichert.
        </p>
      </header>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-brand/30 bg-brand-soft px-3.5 py-2.5 text-xs font-medium text-ink"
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

      <div
        role="tablist"
        aria-label="Ansicht wählen"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-subtle p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={section === 'phrases'}
          onClick={() => setSection('phrases')}
          className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${
            section === 'phrases'
              ? 'bg-card text-ink shadow-xs'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Bookmark className="h-4 w-4" aria-hidden="true" />
          <span>Merkliste ({phrases.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'history'}
          onClick={() => setSection('history')}
          className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${
            section === 'history'
              ? 'bg-card text-ink shadow-xs'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Clock className="h-4 w-4" aria-hidden="true" />
          <span>Verlauf ({sessions.length})</span>
        </button>
      </div>

      {section === 'phrases' && (
        <>
          {phrases.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-card/60 px-6 py-12 text-center">
              <Bookmark
                className="h-9 w-9 text-ink-muted/60"
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold text-ink">
                Noch keine Phrasen gemerkt
              </h2>
              <p className="max-w-xs text-sm leading-relaxed text-ink-muted">
                Tippe nach einem Gespräch beim Feedback einfach auf „Merken“, um nützliche Sätze hier zu sammeln.
              </p>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setSprintOpen(true)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand-soft p-4 text-left transition hover:opacity-95 active:scale-[0.99]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-ink">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-ink">
                      Nachsprech-Training starten
                    </span>
                    <span className="text-xs text-ink-muted">
                      Bis zu 5 gemerkte Phrasen laut üben · +10 XP pro Treffer
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className="h-5 w-5 shrink-0 text-brand"
                  aria-hidden="true"
                />
              </button>

              <ul className="flex flex-col gap-3">
              {phrases.map((item) => (
                <li
                  key={item.id}
                  className={`flex flex-col gap-2.5 rounded-2xl border bg-card p-4 shadow-xs transition ${
                    item.mastered
                      ? 'border-success/40 opacity-80'
                      : 'border-line'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-subtle px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                      {item.scenarioTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeletePhrase(item.id)}
                      aria-label={`„${item.phrase}“ entfernen`}
                      className="rounded-lg p-1.5 text-ink-muted transition hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {item.insteadOf && (
                    <p className="text-xs text-ink-muted">
                      Statt: <span className="line-through">„{item.insteadOf}“</span>
                    </p>
                  )}

                  <p className="text-lg font-semibold leading-snug text-ink">
                    „{item.phrase}“
                  </p>

                  <p className="text-sm leading-relaxed text-ink-muted">
                    {item.explanationDe}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => speak(item.phrase)}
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
                      onClick={() => onToggleMastered(item.id)}
                      aria-pressed={item.mastered}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition active:scale-95 ${
                        item.mastered
                          ? 'bg-success-soft text-success'
                          : 'bg-brand-soft text-brand'
                      }`}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>{item.mastered ? 'Sitzt!' : 'Als gelernt markieren'}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            </>
          )}
        </>
      )}

      {sprintOpen && phrases.length > 0 && (
        <PhraseSprintModal
          phrases={phrases}
          settings={settings}
          onAwardXp={onAwardBonusXp}
          onMarkMastered={onToggleMastered}
          onClose={() => setSprintOpen(false)}
        />
      )}

      {section === 'history' && (
        <>
          {sessions.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-card/60 px-6 py-12 text-center">
              <Clock className="h-9 w-9 text-ink-muted/60" aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink">
                Noch keine gespeicherten Gespräche
              </h2>
              <p className="max-w-xs text-sm leading-relaxed text-ink-muted">
                Sobald du dein erstes Gespräch führst und Feedback anforderst, erscheint es hier.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {sessions.map((session) => {
                const userTurns = session.messages.filter(
                  (m) => m.role === 'user',
                ).length;
                const isText = session.practiceMode === 'text';
                const score = session.feedback?.scores?.overall;
                const grade =
                  typeof score === 'number'
                    ? scoreToGermanGrade(score).grade
                    : null;
                const mins = session.durationSeconds
                  ? Math.max(1, Math.round(session.durationSeconds / 60))
                  : null;
                return (
                  <li
                    key={session.id}
                    className="flex items-center gap-2 rounded-2xl border border-line bg-card p-2 shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenSession(session)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-left transition hover:bg-subtle/60"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                        {isText ? (
                          <Keyboard className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Mic className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-base font-semibold text-ink">
                            {session.scenarioTitle}
                          </p>
                          {grade && (
                            <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand">
                              {grade} · {score}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink-muted">
                          {formatDate(session.createdAt)} ·{' '}
                          {isText ? 'Text' : 'Sprache'} · {userTurns}{' '}
                          {userTurns === 1 ? 'Antwort' : 'Antworten'}
                          {mins ? ` · ${mins} Min.` : ''}
                        </p>
                      </div>
                      <ChevronRight
                        className="h-5 w-5 shrink-0 text-ink-muted"
                        aria-hidden="true"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.id)}
                      aria-label="Gespräch löschen"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-muted transition hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
