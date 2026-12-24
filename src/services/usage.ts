import type { DailyUsage, PracticeMode, TtsProvider, UsageSummary } from '../types';

const USAGE_STORAGE_KEY = 'english_coach_v1_daily_usage';
export const USAGE_CHANGED_EVENT = 'english-coach-usage-changed';

// Conservative Free-Tier daily estimates
export const GROQ_DAILY_CHAR_LIMIT = 3600;
export const GROQ_DAILY_REQ_LIMIT = 100;
export const GEMINI_TTS_DAILY_REQ_LIMIT = 100;

// Average spoken conversation turn estimate (~160 AI characters, ~35s total including listening & speaking)
const AVG_CHARS_PER_TURN = 160;
const AVG_SECONDS_PER_TURN = 35;

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createEmptyUsage(date: string): DailyUsage {
  return {
    date,
    groqTtsChars: 0,
    groqTtsRequests: 0,
    geminiTtsRequests: 0,
    voiceSecondsToday: 0,
    textSecondsToday: 0,
    groqExhausted: false,
    geminiExhausted: false,
    switchWarningShownFor: {
      groq: false,
      gemini: false,
    },
  };
}

function emitUsageChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(USAGE_CHANGED_EVENT));
  }
}

export function loadDailyUsage(): DailyUsage {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(USAGE_STORAGE_KEY);
    if (!raw) return createEmptyUsage(today);
    const parsed = JSON.parse(raw) as Partial<DailyUsage>;
    if (parsed.date !== today) {
      return createEmptyUsage(today);
    }
    return {
      ...createEmptyUsage(today),
      ...parsed,
      date: today,
      switchWarningShownFor: {
        groq: Boolean(parsed.switchWarningShownFor?.groq),
        gemini: Boolean(parsed.switchWarningShownFor?.gemini),
      },
    };
  } catch {
    return createEmptyUsage(today);
  }
}

function saveDailyUsage(usage: DailyUsage): void {
  try {
    localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // ignore storage errors
  }
  emitUsageChanged();
}

export function getGroqRemainingMinutes(usage: DailyUsage): number {
  if (usage.groqExhausted) return 0;
  const remChars = Math.max(0, GROQ_DAILY_CHAR_LIMIT - usage.groqTtsChars);
  const remReqs = Math.max(0, GROQ_DAILY_REQ_LIMIT - usage.groqTtsRequests);
  const turnsByChars = remChars / AVG_CHARS_PER_TURN;
  const turnsLeft = Math.min(turnsByChars, remReqs);
  return Math.max(0, (turnsLeft * AVG_SECONDS_PER_TURN) / 60);
}

export function getGeminiRemainingMinutes(usage: DailyUsage): number {
  if (usage.geminiExhausted) return 0;
  const remReqs = Math.max(0, GEMINI_TTS_DAILY_REQ_LIMIT - usage.geminiTtsRequests);
  return Math.max(0, (remReqs * AVG_SECONDS_PER_TURN) / 60);
}

export function recordGroqTtsUsage(chars: number, chunksCount = 1): {
  usage: DailyUsage;
  shouldWarnSwitch: boolean;
} {
  const usage = loadDailyUsage();
  usage.groqTtsChars += Math.max(0, chars);
  usage.groqTtsRequests += Math.max(1, chunksCount);

  const remMin = getGroqRemainingMinutes(usage);
  const geminiHasRoom =
    !usage.geminiExhausted && getGeminiRemainingMinutes(usage) > 2;

  let shouldWarnSwitch = false;
  if (
    remMin > 0 &&
    remMin <= 2.3 &&
    geminiHasRoom &&
    !usage.switchWarningShownFor.groq
  ) {
    usage.switchWarningShownFor.groq = true;
    shouldWarnSwitch = true;
  }

  saveDailyUsage(usage);
  return { usage, shouldWarnSwitch };
}

export function recordGeminiTtsUsage(): {
  usage: DailyUsage;
  shouldWarnSwitch: boolean;
} {
  const usage = loadDailyUsage();
  usage.geminiTtsRequests += 1;

  const remMin = getGeminiRemainingMinutes(usage);
  const groqHasRoom =
    !usage.groqExhausted && getGroqRemainingMinutes(usage) > 2;

  let shouldWarnSwitch = false;
  if (
    remMin > 0 &&
    remMin <= 2.3 &&
    groqHasRoom &&
    !usage.switchWarningShownFor.gemini
  ) {
    usage.switchWarningShownFor.gemini = true;
    shouldWarnSwitch = true;
  }

  saveDailyUsage(usage);
  return { usage, shouldWarnSwitch };
}

export function markTtsProviderExhausted(provider: 'groq' | 'gemini'): void {
  const usage = loadDailyUsage();
  if (provider === 'groq') {
    usage.groqExhausted = true;
    usage.groqTtsChars = Math.max(usage.groqTtsChars, GROQ_DAILY_CHAR_LIMIT);
    usage.switchWarningShownFor.groq = true;
  } else {
    usage.geminiExhausted = true;
    usage.geminiTtsRequests = Math.max(
      usage.geminiTtsRequests,
      GEMINI_TTS_DAILY_REQ_LIMIT,
    );
    usage.switchWarningShownFor.gemini = true;
  }
  saveDailyUsage(usage);
}

export function replaceDailyUsage(usage: DailyUsage): DailyUsage {
  saveDailyUsage(usage);
  return usage;
}

export function addPracticeSeconds(
  mode: PracticeMode,
  seconds: number,
): DailyUsage {
  const usage = loadDailyUsage();
  const safeSeconds = Math.max(0, Math.round(seconds));
  if (mode === 'voice') {
    usage.voiceSecondsToday += safeSeconds;
  } else {
    usage.textSecondsToday += safeSeconds;
  }
  saveDailyUsage(usage);
  return usage;
}

export function computeUsageSummary(
  usage: DailyUsage,
  activeProvider: TtsProvider,
): UsageSummary {
  const voiceMinutesToday = Math.floor(usage.voiceSecondsToday / 60);
  const textMinutesToday = Math.floor(usage.textSecondsToday / 60);
  const practicedMinutesToday = Math.round(
    (usage.voiceSecondsToday + usage.textSecondsToday) / 60,
  );

  const groqRemainingMin = Math.round(getGroqRemainingMinutes(usage));
  const geminiRemainingMin = Math.round(getGeminiRemainingMinutes(usage));
  const totalRemainingAiMin = groqRemainingMin + geminiRemainingMin;

  const groqUsedPct = usage.groqExhausted
    ? 100
    : Math.min(
        100,
        Math.round(
          Math.max(
            usage.groqTtsChars / GROQ_DAILY_CHAR_LIMIT,
            usage.groqTtsRequests / GROQ_DAILY_REQ_LIMIT,
          ) * 100,
        ),
      );

  const geminiUsedPct = usage.geminiExhausted
    ? 100
    : Math.min(
        100,
        Math.round((usage.geminiTtsRequests / GEMINI_TTS_DAILY_REQ_LIMIT) * 100),
      );

  const activeProviderLabel =
    activeProvider === 'groq'
      ? 'Groq Orpheus'
      : activeProvider === 'gemini'
        ? 'Google Gemini'
        : 'Browser-Stimme';

  const backupProviderLabel =
    activeProvider === 'groq' ? 'Google Gemini' : 'Groq Orpheus';

  const activeProviderRemainingMin =
    activeProvider === 'groq'
      ? groqRemainingMin
      : activeProvider === 'gemini'
        ? geminiRemainingMin
        : 999;

  const activeProviderUsedPct =
    activeProvider === 'groq'
      ? groqUsedPct
      : activeProvider === 'gemini'
        ? geminiUsedPct
        : 0;

  return {
    practicedMinutesToday,
    voiceMinutesToday,
    textMinutesToday,
    groqRemainingMin,
    geminiRemainingMin,
    totalRemainingAiMin,
    groqUsedPct,
    geminiUsedPct,
    activeProviderRemainingMin,
    activeProviderUsedPct,
    activeProviderLabel,
    backupProviderLabel,
  };
}
