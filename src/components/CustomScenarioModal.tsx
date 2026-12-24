import { useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import type { AppSettings, Scenario } from '../types';
import { generateCustomScenarioDraft } from '../services/gemini';

interface CustomScenarioModalProps {
  settings: AppSettings;
  editing?: Scenario | null;
  onSave: (scenario: Scenario) => void;
  onClose: () => void;
}

const LEVEL_OPTIONS = ['A2–B1', 'B1', 'B1–B2', 'B2', 'B2–C1', 'C1'];

export function CustomScenarioModal({
  settings,
  editing,
  onSave,
  onClose,
}: CustomScenarioModalProps) {
  const [title, setTitle] = useState(editing?.title ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [partnerRoleDe, setPartnerRoleDe] = useState(
    editing?.subtitle ?? '',
  );
  const [level, setLevel] = useState(editing?.level ?? 'B1–B2');
  const [customOpening, setCustomOpening] = useState(
    editing?.openingLine ?? '',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    if (!cleanTitle || !cleanDesc) {
      setError('Bitte gib mindestens einen Titel und eine kurze Beschreibung an.');
      return;
    }

    setError(null);
    setSaving(true);

    try {
      const shouldGenerate =
        !editing ||
        cleanTitle !== editing.title ||
        cleanDesc !== editing.description ||
        partnerRoleDe.trim() !== editing.subtitle;

      let partnerRole = editing?.partnerRole ?? '';
      let systemPrompt = editing?.systemPrompt ?? '';
      let openingLine = customOpening.trim();
      let tipDe = editing?.tipDe ?? '';

      if (shouldGenerate || !systemPrompt) {
        const draft = await generateCustomScenarioDraft({
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          title: cleanTitle,
          descriptionDe: cleanDesc,
          partnerRoleDe: partnerRoleDe.trim(),
          level,
        });
        partnerRole = draft.partnerRole;
        systemPrompt = draft.systemPrompt;
        if (!openingLine) openingLine = draft.openingLine;
        tipDe = draft.tipDe;
      }

      if (!openingLine) {
        openingLine =
          "Hello! Lovely to chat with you today. How can I help you get started?";
      }

      const scenario: Scenario = {
        id: editing?.id ?? `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        subtitle: partnerRoleDe.trim() || 'Eigenes Rollenspiel',
        description: cleanDesc,
        level,
        category: 'Eigene',
        icon: 'sparkles',
        partnerRole,
        systemPrompt,
        openingLine,
        tipDe: tipDe || 'Tipp: Sprich oder schreibe einfach frei drauflos!',
        isCustom: true,
      };

      onSave(scenario);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-scenario-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="pb-safe flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-line bg-card shadow-xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-brand" aria-hidden="true" />
            <h2
              id="custom-scenario-title"
              className="text-lg font-semibold text-ink"
            >
              {editing ? 'Szenario bearbeiten' : 'Eigenes Szenario erstellen'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 overflow-y-auto px-5 py-4"
        >
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="cs-title"
              className="text-sm font-semibold text-ink"
            >
              Titel
            </label>
            <input
              id="cs-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z. B. Beim Zahnarzt anrufen"
              maxLength={60}
              className="h-12 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="cs-desc"
              className="text-sm font-semibold text-ink"
            >
              Alltagssituation (auf Deutsch)
            </label>
            <textarea
              id="cs-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="z. B. Ich möchte einen Termin verschieben und fragen, ob Donnerstagvormittag etwas frei ist."
              rows={3}
              maxLength={280}
              className="resize-none rounded-xl border border-line bg-surface p-3.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="cs-role"
              className="text-sm font-semibold text-ink"
            >
              Wer ist dein Gesprächspartner? (optional)
            </label>
            <input
              id="cs-role"
              type="text"
              value={partnerRoleDe}
              onChange={(e) => setPartnerRoleDe(e.target.value)}
              placeholder="z. B. Freundliche Rezeptionistin"
              maxLength={60}
              className="h-12 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="cs-level"
              className="text-sm font-semibold text-ink"
            >
              Ziel-Niveau
            </label>
            <select
              id="cs-level"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="h-12 rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-brand focus:outline-none"
            >
              {LEVEL_OPTIONS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="cs-opening"
              className="text-sm font-semibold text-ink"
            >
              Eigener englischer Startsatz (optional)
            </label>
            <input
              id="cs-opening"
              type="text"
              value={customOpening}
              onChange={(e) => setCustomOpening(e.target.value)}
              placeholder="Leer lassen – die KI erstellt einen passenden Einstieg"
              maxLength={220}
              className="h-12 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
              {error}
            </p>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex h-12 flex-1 items-center justify-center rounded-xl border border-line bg-subtle text-sm font-semibold text-ink transition active:scale-95 disabled:opacity-50"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand text-sm font-semibold text-brand-ink transition hover:bg-brand-hover active:scale-95 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {saving
                  ? 'Wird erstellt...'
                  : editing
                    ? 'Speichern'
                    : 'Szenario anlegen'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
