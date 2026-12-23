export type TabId = 'home' | 'phrasebook' | 'settings';

export type AccentOption = 'en-GB' | 'en-US';

export type ThemePreference = 'system' | 'light' | 'dark';

export type TtsProvider = 'groq' | 'gemini' | 'browser';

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
  icon: 'coffee' | 'hotel' | 'utensils' | 'shopping' | 'message';
  partnerRole: string;
  systemPrompt: string;
  openingLine: string;
  tipDe: string;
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

export interface FeedbackResult {
  summary: string;
  strengths: string[];
  naturalPhrases: NaturalPhraseSuggestion[];
  corrections: GrammarCorrection[];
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
