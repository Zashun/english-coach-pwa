import type {
  AppSettings,
  GeminiVoiceId,
  GroqVoiceId,
  SavedPhrase,
  Scenario,
  SessionRecord,
  TtsProvider,
} from '../types';

const SETTINGS_KEY = 'english_coach_v1_settings';
const PHRASES_KEY = 'english_coach_v1_phrases';
const SESSIONS_KEY = 'english_coach_v1_sessions';
const CUSTOM_SCENARIOS_KEY = 'english_coach_v1_custom_scenarios';
const XP_PENALTY_KEY = 'english_coach_v1_xp_penalty';
const BONUS_XP_KEY = 'english_coach_v1_bonus_xp';
const TOUR_KEY = 'english_coach_v1_tour';
const PRIVACY_ACK_KEY = 'english_coach_v1_privacy_ack';

export interface TourState {
  homeDone: boolean;
  chatDone: boolean;
}

const VALID_TTS_PROVIDERS: TtsProvider[] = ['groq', 'gemini', 'browser'];
const VALID_GROQ_VOICES: GroqVoiceId[] = [
  'hannah',
  'autumn',
  'diana',
  'daniel',
  'austin',
  'troy',
];
const VALID_GEMINI_VOICES: GeminiVoiceId[] = [
  'Aoede',
  'Kore',
  'Leda',
  'Puck',
  'Charon',
];

export const DEFAULT_SETTINGS: AppSettings = {
  groqApiKey: '',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  ttsProvider: 'groq',
  groqVoice: 'hannah',
  geminiVoice: 'Aoede',
  preferredAccent: 'en-GB',
  selectedVoiceUri: '',
  speechRate: 0.95,
  autoSpeak: true,
  showTranscriptByDefault: false,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota / blocked storage
  }
}

export function loadSettings(): AppSettings {
  const stored = readJson<Partial<AppSettings>>(SETTINGS_KEY, {});
  const ttsProvider: TtsProvider = VALID_TTS_PROVIDERS.includes(
    stored.ttsProvider as TtsProvider,
  )
    ? (stored.ttsProvider as TtsProvider)
    : DEFAULT_SETTINGS.ttsProvider;

  const groqVoice: GroqVoiceId = VALID_GROQ_VOICES.includes(
    stored.groqVoice as GroqVoiceId,
  )
    ? (stored.groqVoice as GroqVoiceId)
    : DEFAULT_SETTINGS.groqVoice;

  const geminiVoice: GeminiVoiceId = VALID_GEMINI_VOICES.includes(
    stored.geminiVoice as GeminiVoiceId,
  )
    ? (stored.geminiVoice as GeminiVoiceId)
    : DEFAULT_SETTINGS.geminiVoice;

  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    ttsProvider,
    groqVoice,
    geminiVoice,
    speechRate:
      typeof stored.speechRate === 'number' &&
      stored.speechRate >= 0.6 &&
      stored.speechRate <= 1.5
        ? stored.speechRate
        : DEFAULT_SETTINGS.speechRate,
  };
}

export function saveSettings(settings: AppSettings): void {
  writeJson(SETTINGS_KEY, settings);
}

export function loadPhrases(): SavedPhrase[] {
  const list = readJson<SavedPhrase[]>(PHRASES_KEY, []);
  return Array.isArray(list) ? list : [];
}

function persistPhrases(list: SavedPhrase[]): void {
  writeJson(PHRASES_KEY, list);
}

export function normalizePhrase(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isPhraseSaved(phrases: SavedPhrase[], phraseText: string): boolean {
  const target = normalizePhrase(phraseText);
  return phrases.some((p) => normalizePhrase(p.phrase) === target);
}

export function addPhrase(
  entry: Omit<SavedPhrase, 'id' | 'createdAt' | 'mastered'>,
): SavedPhrase[] {
  const current = loadPhrases();
  if (isPhraseSaved(current, entry.phrase)) {
    return current;
  }
  const next: SavedPhrase[] = [
    {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
      mastered: false,
    },
    ...current,
  ];
  persistPhrases(next);
  return next;
}

export function removePhrase(id: string): SavedPhrase[] {
  const next = loadPhrases().filter((p) => p.id !== id);
  persistPhrases(next);
  return next;
}

export function togglePhraseMastered(id: string): SavedPhrase[] {
  const next = loadPhrases().map((p) =>
    p.id === id ? { ...p, mastered: !p.mastered } : p,
  );
  persistPhrases(next);
  return next;
}

export function loadSessions(): SessionRecord[] {
  const list = readJson<SessionRecord[]>(SESSIONS_KEY, []);
  return Array.isArray(list) ? list : [];
}

function persistSessions(list: SessionRecord[]): void {
  writeJson(SESSIONS_KEY, list.slice(0, 60));
}

export function upsertSession(session: SessionRecord): SessionRecord[] {
  const current = loadSessions();
  const idx = current.findIndex((s) => s.id === session.id);
  const next =
    idx >= 0
      ? current.map((s) => (s.id === session.id ? session : s))
      : [session, ...current];
  next.sort((a, b) => b.createdAt - a.createdAt);
  persistSessions(next);
  return next;
}

export function removeSession(id: string): SessionRecord[] {
  const next = loadSessions().filter((s) => s.id !== id);
  persistSessions(next);
  return next;
}

export function clearAllSessions(): SessionRecord[] {
  persistSessions([]);
  return [];
}

export function loadCustomScenarios(): Scenario[] {
  const list = readJson<Scenario[]>(CUSTOM_SCENARIOS_KEY, []);
  return Array.isArray(list) ? list : [];
}

function persistCustomScenarios(list: Scenario[]): void {
  writeJson(CUSTOM_SCENARIOS_KEY, list);
}

export function upsertCustomScenario(scenario: Scenario): Scenario[] {
  const current = loadCustomScenarios();
  const idx = current.findIndex((s) => s.id === scenario.id);
  const next =
    idx >= 0
      ? current.map((s) => (s.id === scenario.id ? scenario : s))
      : [scenario, ...current];
  persistCustomScenarios(next);
  return next;
}

export function replacePhrases(list: SavedPhrase[]): SavedPhrase[] {
  persistPhrases(list);
  return list;
}

export function replaceSessions(list: SessionRecord[]): SessionRecord[] {
  const trimmed = list.slice(0, 60);
  persistSessions(trimmed);
  return trimmed;
}

export function replaceCustomScenarios(list: Scenario[]): Scenario[] {
  persistCustomScenarios(list);
  return list;
}

export function removeCustomScenario(id: string): Scenario[] {
  const next = loadCustomScenarios().filter((s) => s.id !== id);
  persistCustomScenarios(next);
  return next;
}

export function loadXpPenalty(): number {
  const val = readJson<number>(XP_PENALTY_KEY, 0);
  return typeof val === 'number' && Number.isFinite(val) && val > 0
    ? Math.round(val)
    : 0;
}

export function saveXpPenalty(total: number): number {
  const safe = Math.max(0, Math.round(total));
  writeJson(XP_PENALTY_KEY, safe);
  return safe;
}

export function loadBonusXp(): number {
  const val = readJson<number>(BONUS_XP_KEY, 0);
  return typeof val === 'number' && Number.isFinite(val) && val > 0
    ? Math.round(val)
    : 0;
}

export function saveBonusXp(total: number): number {
  const safe = Math.max(0, Math.round(total));
  writeJson(BONUS_XP_KEY, safe);
  return safe;
}

export function loadTourState(): TourState {
  const stored = readJson<Partial<TourState>>(TOUR_KEY, {});
  return {
    homeDone: Boolean(stored.homeDone),
    chatDone: Boolean(stored.chatDone),
  };
}

export function markTourDone(part: 'home' | 'chat'): TourState {
  const current = loadTourState();
  const next: TourState = {
    ...current,
    ...(part === 'home' ? { homeDone: true } : { chatDone: true }),
  };
  writeJson(TOUR_KEY, next);
  return next;
}

export function resetAllTours(): TourState {
  const next: TourState = { homeDone: false, chatDone: false };
  writeJson(TOUR_KEY, next);
  return next;
}

export function loadPrivacyAck(): boolean {
  return readJson<boolean>(PRIVACY_ACK_KEY, false) === true;
}

export function markPrivacyAckDone(): boolean {
  writeJson(PRIVACY_ACK_KEY, true);
  return true;
}
