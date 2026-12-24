import type {
  CefrLevel,
  ModeStats,
  PracticeMode,
  ProgressStats,
  SessionRecord,
} from '../types';

export const CEFR_ORDER: CefrLevel[] = ['A2', 'B1', 'B1+', 'B2', 'B2+', 'C1'];

interface LevelDef {
  level: number;
  minXp: number;
  title: string;
}

const LEVEL_TABLE: LevelDef[] = [
  { level: 1, minXp: 0, title: 'Einsteigerin' },
  { level: 2, minXp: 120, title: 'Alltags-Starterin' },
  { level: 3, minXp: 300, title: 'Café-Profi' },
  { level: 4, minXp: 550, title: 'Reise-Sicher' },
  { level: 5, minXp: 900, title: 'Gesprächs-Talent' },
  { level: 6, minXp: 1350, title: 'Sprach-Profi' },
  { level: 7, minXp: 1900, title: 'Alltags-Meisterin' },
];

export function getLevelInfo(totalXp: number): {
  level: number;
  levelTitle: string;
  levelStartXp: number;
  nextLevelXp: number;
  levelProgressPct: number;
} {
  const xp = Math.max(0, Math.round(totalXp));
  let current = LEVEL_TABLE[0];

  for (const row of LEVEL_TABLE) {
    if (xp >= row.minXp) current = row;
  }

  const nextRow = LEVEL_TABLE.find((r) => r.level === current.level + 1);
  if (nextRow) {
    const span = nextRow.minXp - current.minXp;
    const pct = Math.min(100, Math.round(((xp - current.minXp) / span) * 100));
    return {
      level: current.level,
      levelTitle: current.title,
      levelStartXp: current.minXp,
      nextLevelXp: nextRow.minXp,
      levelProgressPct: pct,
    };
  }

  // Beyond level 7: each extra level takes 650 XP
  const extraXp = xp - current.minXp;
  const extraLevels = Math.floor(extraXp / 650);
  const level = current.level + extraLevels;
  const levelStartXp = current.minXp + extraLevels * 650;
  const nextLevelXp = levelStartXp + 650;
  const levelProgressPct = Math.min(
    100,
    Math.round(((xp - levelStartXp) / 650) * 100),
  );

  return {
    level,
    levelTitle: 'Fließend im Alltag',
    levelStartXp,
    nextLevelXp,
    levelProgressPct,
  };
}

export function scoreToGermanGrade(score: number): {
  grade: string;
  label: string;
} {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  if (s >= 94) return { grade: '1', label: 'Hervorragend' };
  if (s >= 89) return { grade: '1-', label: 'Sehr gut' };
  if (s >= 84) return { grade: '2+', label: 'Stark' };
  if (s >= 78) return { grade: '2', label: 'Gut' };
  if (s >= 72) return { grade: '2-', label: 'Solide' };
  if (s >= 66) return { grade: '3+', label: 'Ordentlich' };
  if (s >= 59) return { grade: '3', label: 'Guter Weg' };
  if (s >= 52) return { grade: '3-', label: 'Ausbaufähig' };
  if (s >= 44) return { grade: '4', label: 'Dranbleiben' };
  return { grade: '4-', label: 'Übung macht’s' };
}

export function getTranslationXpCost(text: string): number {
  const len = text.trim().length;
  if (len <= 80) return 5;
  if (len <= 170) return 10;
  return 15;
}

export function calculateSessionXp(params: {
  mode: PracticeMode;
  userTurns: number;
  overallScore: number;
}): number {
  const turns = Math.max(1, Math.min(12, params.userTurns));
  const score = Math.max(0, Math.min(100, params.overallScore));
  if (params.mode === 'voice') {
    return Math.max(25, turns * 8 + Math.round(score * 0.65));
  }
  return Math.max(15, turns * 5 + Math.round(score * 0.45));
}

function estimateCefrFromSessions(
  evaluated: SessionRecord[],
  fallbackScore: number,
): CefrLevel {
  const recent = evaluated
    .filter((s) => s.feedback?.estimatedCefr)
    .slice(0, 6);

  if (recent.length > 0) {
    const avgIdx =
      recent.reduce((sum, s) => {
        const idx = CEFR_ORDER.indexOf(s.feedback!.estimatedCefr!);
        return sum + (idx >= 0 ? idx : 1);
      }, 0) / recent.length;
    return CEFR_ORDER[Math.max(0, Math.min(CEFR_ORDER.length - 1, Math.round(avgIdx)))];
  }

  if (fallbackScore >= 90) return 'B2+';
  if (fallbackScore >= 80) return 'B2';
  if (fallbackScore >= 70) return 'B1+';
  if (fallbackScore >= 58) return 'B1';
  return 'A2';
}

function buildModeStats(sessions: SessionRecord[]): ModeStats {
  const evaluated = sessions.filter(
    (s) => typeof s.feedback?.scores?.overall === 'number',
  );
  const xp = sessions.reduce((sum, s) => sum + (s.feedback?.xpEarned ?? 0), 0);

  if (evaluated.length === 0) {
    return {
      count: sessions.length,
      avgScore: null,
      germanGrade: null,
      gradeLabel: null,
      xp,
    };
  }

  // Rolling average over last 10 evaluated sessions
  const recent = evaluated.slice(0, 10);
  const avgScore = Math.round(
    recent.reduce((sum, s) => sum + (s.feedback!.scores!.overall ?? 0), 0) /
      recent.length,
  );
  const { grade, label } = scoreToGermanGrade(avgScore);

  return {
    count: sessions.length,
    avgScore,
    germanGrade: grade,
    gradeLabel: label,
    xp,
  };
}

const WEEKLY_GOAL_TARGET = 3;

function getStartOfIsoWeek(date: Date): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diffToMonday);
  return d.getTime();
}

export function computeProgressStats(
  sessions: SessionRecord[],
  xpPenaltyTotal = 0,
  bonusXpTotal = 0,
): ProgressStats {
  const sorted = [...sessions].sort((a, b) => b.createdAt - a.createdAt);
  const voiceSessions = sorted.filter(
    (s) => (s.practiceMode ?? 'voice') === 'voice',
  );
  const textSessions = sorted.filter((s) => s.practiceMode === 'text');

  const voice = buildModeStats(voiceSessions);
  const text = buildModeStats(textSessions);

  const earnedXp = voice.xp + text.xp + Math.max(0, Math.round(bonusXpTotal));
  const totalXp = Math.max(
    0,
    earnedXp - Math.max(0, Math.round(xpPenaltyTotal)),
  );
  const levelInfo = getLevelInfo(totalXp);

  const weekStart = getStartOfIsoWeek(new Date());
  const weeklySessionsCount = sorted.filter(
    (s) => s.createdAt >= weekStart && s.messages.some((m) => m.role === 'user'),
  ).length;

  let combinedScore: number | null = null;
  if (voice.avgScore !== null && text.avgScore !== null) {
    // Active speaking weighs slightly higher (60% voice / 40% text)
    combinedScore = Math.round(voice.avgScore * 0.6 + text.avgScore * 0.4);
  } else if (voice.avgScore !== null) {
    combinedScore = voice.avgScore;
  } else if (text.avgScore !== null) {
    combinedScore = text.avgScore;
  }

  const combinedMeta =
    combinedScore !== null ? scoreToGermanGrade(combinedScore) : null;

  const evaluated = sorted.filter(
    (s) => typeof s.feedback?.scores?.overall === 'number',
  );
  const estimatedCefr =
    combinedScore !== null
      ? estimateCefrFromSessions(evaluated, combinedScore)
      : null;

  return {
    totalXp,
    ...levelInfo,
    combinedScore,
    combinedGrade: combinedMeta?.grade ?? null,
    combinedGradeLabel: combinedMeta?.label ?? null,
    estimatedCefr,
    voice,
    text,
    evaluatedCount: evaluated.length,
    weeklySessionsCount,
    weeklyGoalTarget: WEEKLY_GOAL_TARGET,
  };
}
