import { useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Loader2,
  Mic,
  RotateCcw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { AppSettings, SavedPhrase } from '../types';
import { SpeechRecorder } from '../services/stt';
import {
  buildSpeakOptions,
  primeAudioPlayback,
  speakText,
  stopSpeaking,
} from '../services/tts';

interface PhraseSprintModalProps {
  phrases: SavedPhrase[];
  settings: AppSettings;
  onAwardXp: (xp: number) => void;
  onMarkMastered: (id: string) => void;
  onClose: () => void;
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function computeSpeechMatch(spoken: string, target: string): number {
  const targetWords = normalizeWords(target);
  const spokenWords = normalizeWords(spoken);
  if (targetWords.length === 0 || spokenWords.length === 0) return 0;

  const spokenSet = new Set(spokenWords);
  let matched = 0;
  for (const w of targetWords) {
    if (spokenSet.has(w)) matched += 1;
  }
  return Math.round((matched / targetWords.length) * 100);
}

export function PhraseSprintModal({
  phrases,
  settings,
  onAwardXp,
  onMarkMastered,
  onClose,
}: PhraseSprintModalProps) {
  const [deck] = useState<SavedPhrase[]>(() => {
    const unmastered = phrases.filter((p) => !p.mastered);
    const mastered = phrases.filter((p) => p.mastered);
    return [...unmastered, ...mastered].slice(0, 5);
  });

  const [index, setIndex] = useState(0);
  const [recording, setRecording] = useState(false);
  const [checking, setChecking] = useState(false);
  const [heardText, setHeardText] = useState<string | null>(null);
  const [matchPct, setMatchPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [earnedXp, setEarnedXp] = useState(0);
  const [awardedIds, setAwardedIds] = useState<Record<string, boolean>>({});
  const [finished, setFinished] = useState(false);

  const recorderRef = useRef<SpeechRecorder | null>(null);

  useEffect(() => {
    recorderRef.current = new SpeechRecorder();
    return () => {
      recorderRef.current?.cancel();
      stopSpeaking();
    };
  }, []);

  const current = deck[index];

  const handlePlay = () => {
    if (!current) return;
    primeAudioPlayback();
    speakText(current.phrase, buildSpeakOptions(settings));
  };

  const handleToggleRecord = async () => {
    const recorder = recorderRef.current;
    if (!recorder || !current || checking) return;

    if (recording) {
      setRecording(false);
      setChecking(true);
      setError(null);
      try {
        const transcript = await recorder.stop();
        const score = computeSpeechMatch(transcript, current.phrase);
        setHeardText(transcript);
        setMatchPct(score);

        if (score >= 70 && !awardedIds[current.id]) {
          setAwardedIds((prev) => ({ ...prev, [current.id]: true }));
          setEarnedXp((prev) => prev + 10);
          onAwardXp(10);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Aufnahme konnte nicht geprüft werden.',
        );
      } finally {
        setChecking(false);
      }
      return;
    }

    stopSpeaking();
    setError(null);
    setHeardText(null);
    setMatchPct(null);

    try {
      await recorder.start({
        groqApiKey: settings.groqApiKey,
        accent: settings.preferredAccent,
      });
      setRecording(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Mikrofon konnte nicht gestartet werden.',
      );
    }
  };

  const handleNext = () => {
    recorderRef.current?.cancel();
    stopSpeaking();
    setRecording(false);
    setHeardText(null);
    setMatchPct(null);
    setError(null);
    if (index + 1 >= deck.length) {
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sprint-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="pb-safe flex w-full max-w-md flex-col gap-4 rounded-t-3xl border border-line bg-card p-5 shadow-xl sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-brand" aria-hidden="true" />
            <h2 id="sprint-title" className="text-base font-bold text-ink">
              Nachsprech-Training
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Training schließen"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {finished || !current ? (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="text-xl font-bold text-ink">Training geschafft!</h3>
              <p className="text-sm text-ink-muted">
                Du hast {deck.length}{' '}
                {deck.length === 1 ? 'Phrase' : 'Phrasen'} laut geübt und{' '}
                <strong className="text-brand">+{earnedXp} XP</strong> gesammelt.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 flex h-12 w-full items-center justify-center rounded-2xl bg-brand text-sm font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95"
            >
              Fertig
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
              <span>
                Karte {index + 1} von {deck.length}
              </span>
              <span className="font-semibold text-brand">
                +{earnedXp} XP verdient
              </span>
            </div>

            <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-4 text-center">
              <p className="text-xl font-bold leading-snug text-ink">
                „{current.phrase}“
              </p>
              <p className="text-xs leading-relaxed text-ink-muted">
                {current.explanationDe}
              </p>
              <button
                type="button"
                onClick={handlePlay}
                className="mx-auto mt-1 inline-flex h-10 items-center gap-1.5 rounded-full bg-brand-soft px-4 text-xs font-semibold text-brand transition active:scale-95"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Vorhören</span>
              </button>
            </div>

            {error && (
              <p className="rounded-xl bg-danger-soft px-3 py-2 text-center text-xs text-danger">
                {error}
              </p>
            )}

            {matchPct !== null && heardText !== null && (
              <div
                className={`flex flex-col gap-1.5 rounded-2xl border p-3.5 text-center ${
                  matchPct >= 70
                    ? 'border-success/40 bg-success-soft'
                    : 'border-accent/40 bg-accent-soft'
                }`}
              >
                <p className="text-sm font-bold text-ink">
                  {matchPct >= 70
                    ? `Super ausgesprochen! (${matchPct}% · +10 XP)`
                    : `Fast! (${matchPct}% erkannt – probier’s gern nochmal)`}
                </p>
                <p className="text-xs text-ink-muted">
                  Verstanden: „{heardText}“
                </p>
                {matchPct >= 70 && !current.mastered && (
                  <button
                    type="button"
                    onClick={() => onMarkMastered(current.id)}
                    className="mx-auto mt-1 inline-flex items-center gap-1 rounded-lg bg-card px-3 py-1 text-xs font-semibold text-success shadow-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Als „Sitzt!“ markieren</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleToggleRecord}
                disabled={checking}
                className={`flex h-20 w-20 items-center justify-center rounded-full shadow-md transition active:scale-95 disabled:opacity-60 ${
                  recording
                    ? 'bg-danger text-white'
                    : 'bg-brand text-brand-ink hover:bg-brand-hover'
                }`}
                aria-label={
                  recording ? 'Aufnahme stoppen' : 'Laut nachsprechen'
                }
              >
                {checking ? (
                  <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
                ) : recording ? (
                  <Square className="h-7 w-7 fill-current" aria-hidden="true" />
                ) : (
                  <Mic className="h-8 w-8" aria-hidden="true" />
                )}
              </button>
              <span className="text-xs text-ink-muted">
                {checking
                  ? 'Prüfe Aussprache...'
                  : recording
                    ? 'Tippe zum Stoppen'
                    : 'Tippen & laut nachsprechen'}
              </span>
            </div>

            <div className="flex gap-2 pt-1">
              {matchPct !== null && matchPct < 70 && (
                <button
                  type="button"
                  onClick={() => {
                    setHeardText(null);
                    setMatchPct(null);
                  }}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-subtle text-xs font-semibold text-ink"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Nochmal</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="flex h-11 flex-1 items-center justify-center rounded-xl bg-brand-soft text-xs font-semibold text-brand transition hover:opacity-90 active:scale-95"
              >
                {index + 1 >= deck.length ? 'Abschließen' : 'Nächste Karte'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
