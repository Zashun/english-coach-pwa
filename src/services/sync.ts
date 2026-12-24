import type {
  AppSettings,
  DailyUsage,
  SavedPhrase,
  Scenario,
  SessionRecord,
} from '../types';
import { isProxyConfigured, PROXY_URL } from './proxy';
import { normalizePhrase } from './storage';

const SYNC_CODE_KEY = 'english_coach_v1_sync_code';

const FRIENDLY_WORDS = [
  'SUN',
  'TEA',
  'OAK',
  'SKY',
  'SEA',
  'ROSE',
  'STAR',
  'BIRD',
  'HILL',
  'MOON',
  'LEAF',
  'BLUE',
  'GOLD',
  'WARM',
  'CAFE',
  'PARK',
  'LAKE',
  'PINE',
  'WAVE',
  'DAWN',
  'MINT',
  'PEAR',
  'PLUM',
  'LILY',
];

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudSyncPayload {
  version: 1;
  sessions: SessionRecord[];
  phrases: SavedPhrase[];
  customScenarios: Scenario[];
  dailyUsage: DailyUsage;
  xpPenaltyTotal?: number;
  bonusXpTotal?: number;
  preferences: {
    ttsProvider: AppSettings['ttsProvider'];
    groqVoice: AppSettings['groqVoice'];
    geminiVoice: AppSettings['geminiVoice'];
    preferredAccent: AppSettings['preferredAccent'];
    speechRate: AppSettings['speechRate'];
    autoSpeak: AppSettings['autoSpeak'];
    showTranscriptByDefault: AppSettings['showTranscriptByDefault'];
  };
}

export function normalizeSyncCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidSyncCode(code: string): boolean {
  const clean = normalizeSyncCode(code);
  return clean.length >= 6 && clean.length <= 48 && /^[A-Z0-9-]+$/.test(clean);
}

export function generateSyncCode(): string {
  const bytes = new Uint32Array(2);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    bytes[0] = Math.floor(Math.random() * 1_000_000);
    bytes[1] = Math.floor(Math.random() * 1_000_000);
  }
  const digits = String(1000 + (bytes[0] % 9000));
  const word = FRIENDLY_WORDS[bytes[1] % FRIENDLY_WORDS.length];
  return `COACH-${digits}-${word}`;
}

export function initOrLoadSyncCode(): { code: string; fromUrl: boolean } {
  // Check if opened via a device-pairing link (?sync=COACH-XXXX-WORD)
  if (typeof window !== 'undefined') {
    try {
      const url = new URL(window.location.href);
      const param = url.searchParams.get('sync');
      if (param && isValidSyncCode(param)) {
        const clean = normalizeSyncCode(param);
        localStorage.setItem(SYNC_CODE_KEY, clean);
        url.searchParams.delete('sync');
        window.history.replaceState({}, '', url.toString());
        return { code: clean, fromUrl: true };
      }
    } catch {
      // ignore URL parsing errors
    }
  }

  try {
    const existing = localStorage.getItem(SYNC_CODE_KEY);
    if (existing && isValidSyncCode(existing)) {
      return { code: normalizeSyncCode(existing), fromUrl: false };
    }
  } catch {
    // ignore
  }

  const fresh = generateSyncCode();
  saveSyncCode(fresh);
  return { code: fresh, fromUrl: false };
}

export function saveSyncCode(code: string): string {
  const clean = normalizeSyncCode(code);
  try {
    localStorage.setItem(SYNC_CODE_KEY, clean);
  } catch {
    // ignore
  }
  return clean;
}

export function buildSyncShareUrl(syncCode: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('sync', normalizeSyncCode(syncCode));
  return url.toString();
}

export function mergeSessions(
  local: SessionRecord[],
  remote: SessionRecord[],
): SessionRecord[] {
  const byId = new Map<string, SessionRecord>();
  for (const s of [...remote, ...local]) {
    const prev = byId.get(s.id);
    if (!prev) {
      byId.set(s.id, s);
      continue;
    }
    const prevScore =
      (prev.feedback ? 1000 : 0) +
      prev.messages.length * 10 +
      (prev.durationSeconds ?? 0);
    const nextScore =
      (s.feedback ? 1000 : 0) + s.messages.length * 10 + (s.durationSeconds ?? 0);
    if (nextScore >= prevScore) {
      byId.set(s.id, s);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 60);
}

export function mergePhrases(
  local: SavedPhrase[],
  remote: SavedPhrase[],
): SavedPhrase[] {
  const byKey = new Map<string, SavedPhrase>();
  for (const p of [...remote, ...local]) {
    const key = normalizePhrase(p.phrase);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, p);
    } else {
      byKey.set(key, {
        ...prev,
        ...p,
        mastered: prev.mastered || p.mastered,
        createdAt: Math.min(prev.createdAt, p.createdAt),
      });
    }
  }
  return Array.from(byKey.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export function mergeCustomScenarios(
  local: Scenario[],
  remote: Scenario[],
): Scenario[] {
  const byId = new Map<string, Scenario>();
  for (const s of [...remote, ...local]) {
    byId.set(s.id, s);
  }
  return Array.from(byId.values());
}

export function mergeDailyUsage(
  local: DailyUsage,
  remote?: DailyUsage,
): DailyUsage {
  if (!remote || remote.date !== local.date) {
    return local;
  }
  return {
    date: local.date,
    groqTtsChars: Math.max(local.groqTtsChars, remote.groqTtsChars),
    groqTtsRequests: Math.max(local.groqTtsRequests, remote.groqTtsRequests),
    geminiTtsRequests: Math.max(
      local.geminiTtsRequests,
      remote.geminiTtsRequests,
    ),
    voiceSecondsToday: Math.max(
      local.voiceSecondsToday,
      remote.voiceSecondsToday,
    ),
    textSecondsToday: Math.max(local.textSecondsToday, remote.textSecondsToday),
    groqExhausted: local.groqExhausted || remote.groqExhausted,
    geminiExhausted: local.geminiExhausted || remote.geminiExhausted,
    switchWarningShownFor: {
      groq:
        local.switchWarningShownFor.groq || remote.switchWarningShownFor.groq,
      gemini:
        local.switchWarningShownFor.gemini ||
        remote.switchWarningShownFor.gemini,
    },
  };
}

export async function pullCloudProfile(syncCode: string): Promise<{
  found: boolean;
  payload: Partial<CloudSyncPayload> | null;
  updatedAt: string | null;
}> {
  if (!isProxyConfigured()) {
    throw new Error('Cloud-Sync ist nur mit aktivem Server-Proxy verfügbar.');
  }

  const resp = await fetch(PROXY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'sync-pull',
      syncCode: normalizeSyncCode(syncCode),
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    found?: boolean;
    payload?: Partial<CloudSyncPayload> | null;
    updatedAt?: string | null;
    error?: string;
  };

  if (!resp.ok) {
    throw new Error(data.error ?? `Cloud-Sync Fehler (${resp.status})`);
  }

  return {
    found: Boolean(data.found),
    payload: data.payload ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export async function pushCloudProfile(
  syncCode: string,
  payload: CloudSyncPayload,
): Promise<{ updatedAt: string }> {
  if (!isProxyConfigured()) {
    throw new Error('Cloud-Sync ist nur mit aktivem Server-Proxy verfügbar.');
  }

  const resp = await fetch(PROXY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'sync-push',
      syncCode: normalizeSyncCode(syncCode),
      payload,
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    updatedAt?: string;
    error?: string;
  };

  if (!resp.ok) {
    throw new Error(data.error ?? `Cloud-Speichern fehlgeschlagen (${resp.status})`);
  }

  return { updatedAt: data.updatedAt ?? new Date().toISOString() };
}
