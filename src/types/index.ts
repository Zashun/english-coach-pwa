export type TabId = 'home' | 'phrasebook' | 'settings';

export type AccentOption = 'en-GB' | 'en-US';

export type ThemePreference = 'system' | 'light' | 'dark';

export type TtsProvider = 'groq' | 'gemini' | 'browser';

export type PracticeMode = 'voice' | 'text';

export type CefrLevel = 'A2' | 'B1' | 'B1+' | 'B2' | 'B2+' | 'C1';

export type ScenarioCategory =
  | 'Alltag'
  | 'Reisen'
  | 'Service'
  | 'Soziales'
  | 'Eigene';

export type ScenarioIconId =
  | 'coffee'
  | 'hotel'
  | 'utensils'
  | 'shopping'
  | 'message'
  | 'plane'
  | 'heart'
  | 'map'
  | 'users'
  | 'calendar'
  | 'car'
  | 'sparkles';

export type GroqVoiceId =
  | 'hannah'
  | 'autumn'
  | 'diana'
  | 'daniel'
  | 'austin'
  | 'troy';

export type GeminiVoiceId = 'Aoede' | 'Kore' | 'Leda' | 'Puck' | 'Charon';

export type VoiceStatus =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'loading-audio'
  | 'speaking';

export interface Scenario {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  level: string;
  category: ScenarioCategory;
  icon: ScenarioIconId;
  partnerRole: string;
  systemPrompt: string;
  openingLine: string;
  tipDe: string;
  missions?: string[];
  isCustom?: boolean;
  requiredLevel?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
}

export interface NaturalPhraseSuggestion {
  insteadOf: string;
  sayRather: string;
  explanationDe: string;
}

export interface GrammarCorrection {
  original: string;
  corrected: string;
  explanationDe: string;
}

export interface FeedbackScores {
  overall: number;
  naturalness: number;
  grammarVocab: number;
  fluency: number;
}

export interface FeedbackResult {
  summary: string;
  strengths: string[];
  naturalPhrases: NaturalPhraseSuggestion[];
  corrections: GrammarCorrection[];
  scores?: FeedbackScores;
  estimatedCefr?: CefrLevel;
  xpEarned?: number;
  missionsCompleted?: number;
  missionsTotal?: number;
  missionBonusXp?: number;
}

export interface SavedPhrase {
  id: string;
  phrase: string;
  insteadOf?: string;
  explanationDe: string;
  scenarioTitle: string;
  kind: 'natural' | 'correction';
  createdAt: number;
  mastered: boolean;
}

export interface SessionRecord {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  createdAt: number;
  messages: ChatMessage[];
  feedback?: FeedbackResult;
  practiceMode?: PracticeMode;
  durationSeconds?: number;
}

export interface DailyUsage {
  date: string;
  groqTtsChars: number;
  groqTtsRequests: number;
  geminiTtsRequests: number;
  voiceSecondsToday: number;
  textSecondsToday: number;
  groqExhausted: boolean;
  geminiExhausted: boolean;
  switchWarningShownFor: {
    groq: boolean;
    gemini: boolean;
  };
}

export interface UsageSummary {
  practicedMinutesToday: number;
  voiceMinutesToday: number;
  textMinutesToday: number;
  groqRemainingMin: number;
  geminiRemainingMin: number;
  totalRemainingAiMin: number;
  groqUsedPct: number;
  geminiUsedPct: number;
  activeProviderRemainingMin: number;
  activeProviderUsedPct: number;
  activeProviderLabel: string;
  backupProviderLabel: string;
}

export interface ModeStats {
  count: number;
  avgScore: number | null;
  germanGrade: string | null;
  gradeLabel: string | null;
  xp: number;
}

export interface ProgressStats {
  totalXp: number;
  level: number;
  levelTitle: string;
  levelStartXp: number;
  nextLevelXp: number;
  levelProgressPct: number;
  combinedScore: number | null;
  combinedGrade: string | null;
  combinedGradeLabel: string | null;
  estimatedCefr: CefrLevel | null;
  voice: ModeStats;
  text: ModeStats;
  evaluatedCount: number;
  weeklySessionsCount: number;
  weeklyGoalTarget: number;
}

export interface AppSettings {
  groqApiKey: string;
  geminiApiKey: string;
  geminiModel: string;
  ttsProvider: TtsProvider;
  groqVoice: GroqVoiceId;
  geminiVoice: GeminiVoiceId;
  preferredAccent: AccentOption;
  selectedVoiceUri: string;
  speechRate: number;
  autoSpeak: boolean;
  showTranscriptByDefault: boolean;
}
