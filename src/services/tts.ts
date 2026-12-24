import type {
  AccentOption,
  AppSettings,
  GeminiVoiceId,
  GroqVoiceId,
  TtsProvider,
} from '../types';
import { isProxyConfigured, PROXY_URL } from './proxy';
import {
  markTtsProviderExhausted,
  recordGeminiTtsUsage,
  recordGroqTtsUsage,
} from './usage';

export interface VoiceChoice<T extends string> {
  id: T;
  label: string;
}

export const GROQ_VOICES: VoiceChoice<GroqVoiceId>[] = [
  { id: 'hannah', label: 'Hannah – Klar & freundlich' },
  { id: 'autumn', label: 'Autumn – Warm & ruhig' },
  { id: 'diana', label: 'Diana – Lebendig' },
  { id: 'daniel', label: 'Daniel – Warm, männlich' },
  { id: 'austin', label: 'Austin – Locker, männlich' },
  { id: 'troy', label: 'Troy – Klar, männlich' },
];

export const GEMINI_VOICES: VoiceChoice<GeminiVoiceId>[] = [
  { id: 'Aoede', label: 'Aoede – Warm & natürlich' },
  { id: 'Kore', label: 'Kore – Klar & freundlich' },
  { id: 'Leda', label: 'Leda – Sanft & ruhig' },
  { id: 'Puck', label: 'Puck – Locker, männlich' },
  { id: 'Charon', label: 'Charon – Ruhig & tief, männlich' },
];

export interface SpeakOptions {
  provider: TtsProvider;
  groqApiKey: string;
  geminiApiKey: string;
  groqVoice: GroqVoiceId;
  geminiVoice: GeminiVoiceId;
  accent: AccentOption;
  voiceUri?: string;
  rate: number;
  bypassCooldown?: boolean;
  onLoading?: () => void;
  onStart?: () => void;
  onEnd?: () => void;
  onNotice?: (message: string) => void;
  onError?: (message: string) => void;
}

export function buildSpeakOptions(
  settings: AppSettings,
  callbacks: Pick<
    SpeakOptions,
    'bypassCooldown' | 'onLoading' | 'onStart' | 'onEnd' | 'onNotice' | 'onError'
  > = {},
): SpeakOptions {
  return {
    provider: settings.ttsProvider,
    groqApiKey: settings.groqApiKey,
    geminiApiKey: settings.geminiApiKey,
    groqVoice: settings.groqVoice,
    geminiVoice: settings.geminiVoice,
    accent: settings.preferredAccent,
    voiceUri: settings.selectedVoiceUri,
    rate: settings.speechRate,
    ...callbacks,
  };
}

type QuotaScope = 'none' | 'minute' | 'day';

class TtsProviderError extends Error {
  readonly quotaScope: QuotaScope;
  readonly retryAfterMs: number;

  constructor(message: string, quotaScope: QuotaScope = 'none', retryAfterMs = 0) {
    super(message);
    this.name = 'TtsProviderError';
    this.quotaScope = quotaScope;
    this.retryAfterMs = retryAfterMs;
  }

  get isQuota(): boolean {
    return this.quotaScope !== 'none';
  }
}

// --- Circuit Breaker / Cooldown state persisted in localStorage ---
const COOLDOWN_STORAGE_KEY = 'english_coach_v1_tts_cooldowns';
const MINUTE_COOLDOWN_MS = 65_000; // 65s for RPM/TPM limits
const DAY_COOLDOWN_MS = 60 * 60_000; // 60m for RPD/TPD daily limits

interface CooldownEntry {
  until: number;
  scope: QuotaScope;
  notified: boolean;
}

type CooldownMap = Partial<Record<'groq' | 'gemini', CooldownEntry>>;

function loadCooldowns(): CooldownMap {
  try {
    const raw = localStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as CooldownMap;
  } catch {
    return {};
  }
}

function saveCooldowns(map: CooldownMap): void {
  try {
    localStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function getActiveCooldown(provider: 'groq' | 'gemini'): CooldownEntry | null {
  const map = loadCooldowns();
  const entry = map[provider];
  if (!entry) return null;
  if (Date.now() >= entry.until) {
    delete map[provider];
    saveCooldowns(map);
    return null;
  }
  return entry;
}

function recordProviderCooldown(
  provider: 'groq' | 'gemini',
  err: TtsProviderError,
): void {
  if (!err.isQuota) return;
  if (err.quotaScope === 'day') {
    markTtsProviderExhausted(provider);
  }
  const duration =
    err.retryAfterMs > 0
      ? err.retryAfterMs
      : err.quotaScope === 'day'
        ? DAY_COOLDOWN_MS
        : MINUTE_COOLDOWN_MS;
  const map = loadCooldowns();
  map[provider] = {
    until: Date.now() + duration,
    scope: err.quotaScope,
    notified: true,
  };
  saveCooldowns(map);
}

export function clearProviderCooldown(provider?: 'groq' | 'gemini'): void {
  if (!provider) {
    saveCooldowns({});
    return;
  }
  const map = loadCooldowns();
  delete map[provider];
  saveCooldowns(map);
}

// --- Persistent Disk Cache (Cache Storage API) + In-Memory Object URL Cache ---
const DISK_CACHE_NAME = 'english-coach-tts-v1';
const MAX_DISK_CACHE_CLIPS = 140;
const MAX_MEM_CACHE_ENTRIES = 35;
const memAudioCache = new Map<string, string[]>();

function hashText(input: string): string {
  // Fast deterministic 64-bit FNV-1a (works in both HTTPS and non-HTTPS LAN contexts)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x811c9dc5);
  }
  return `${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}-${input.length}`;
}

function makeDiskUrl(cacheKey: string, chunkIndex: number): string {
  return `https://tts-cache.local/v1/${encodeURIComponent(cacheKey)}/chunk-${chunkIndex}.wav`;
}

function getMemCachedUrls(key: string): string[] | undefined {
  const existing = memAudioCache.get(key);
  if (!existing) return undefined;
  memAudioCache.delete(key);
  memAudioCache.set(key, existing);
  return existing;
}

function setMemCachedUrls(key: string, urls: string[]): void {
  const prev = memAudioCache.get(key);
  if (prev) {
    prev.forEach((u) => URL.revokeObjectURL(u));
    memAudioCache.delete(key);
  }
  memAudioCache.set(key, urls);
  while (memAudioCache.size > MAX_MEM_CACHE_ENTRIES) {
    const oldestKey = memAudioCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldUrls = memAudioCache.get(oldestKey);
    oldUrls?.forEach((u) => URL.revokeObjectURL(u));
    memAudioCache.delete(oldestKey);
  }
}

async function loadCachedUrls(cacheKey: string): Promise<string[] | null> {
  const inMem = getMemCachedUrls(cacheKey);
  if (inMem && inMem.length > 0) return inMem;

  if (typeof window === 'undefined' || !('caches' in window)) {
    return null;
  }

  try {
    const cache = await window.caches.open(DISK_CACHE_NAME);
    const firstResp = await cache.match(makeDiskUrl(cacheKey, 0));
    if (!firstResp) return null;

    const countHeader = firstResp.headers.get('X-Chunk-Count');
    const chunkCount = Math.max(1, parseInt(countHeader ?? '1', 10) || 1);

    const blobs: Blob[] = [await firstResp.blob()];
    for (let i = 1; i < chunkCount; i++) {
      const partResp = await cache.match(makeDiskUrl(cacheKey, i));
      if (!partResp) return null;
      blobs.push(await partResp.blob());
    }

    const urls = blobs.map((b) => URL.createObjectURL(b));
    setMemCachedUrls(cacheKey, urls);
    return urls;
  } catch {
    return null;
  }
}

async function saveBlobsToCache(cacheKey: string, blobs: Blob[]): Promise<string[]> {
  const urls = blobs.map((b) => URL.createObjectURL(b));
  setMemCachedUrls(cacheKey, urls);

  if (typeof window !== 'undefined' && 'caches' in window && blobs.length > 0) {
    void (async () => {
      try {
        const cache = await window.caches.open(DISK_CACHE_NAME);
        for (let i = 0; i < blobs.length; i++) {
          const headers = new Headers({
            'Content-Type': blobs[i].type || 'audio/wav',
            'X-Chunk-Count': String(blobs.length),
          });
          await cache.put(
            makeDiskUrl(cacheKey, i),
            new Response(blobs[i], { headers }),
          );
        }
        // Keep persistent cache bounded so phone storage never bloats
        const keys = await cache.keys();
        if (keys.length > MAX_DISK_CACHE_CLIPS) {
          const excess = keys.length - MAX_DISK_CACHE_CLIPS;
          for (let i = 0; i < excess; i++) {
            await cache.delete(keys[i]);
          }
        }
      } catch {
        // ignore quota/private-mode storage restrictions
      }
    })();
  }

  return urls;
}

// --- Browser Voice Helpers ---
const QUALITY_PATTERNS: RegExp[] = [
  /natural/i,
  /neural/i,
  /online/i,
  /enhanced/i,
  /premium/i,
  /siri/i,
  /google uk english/i,
  /google us english/i,
  /google/i,
  /serena/i,
  /daniel/i,
  /martha/i,
  /kate/i,
  /oliver/i,
  /samantha/i,
  /karen/i,
  /moira/i,
  /libby/i,
  /sonia/i,
  /aria/i,
  /jenny/i,
];

function scoreVoice(
  voice: SpeechSynthesisVoice,
  preferredAccent: AccentOption,
): number {
  const lang = voice.lang.replace('_', '-').toLowerCase();
  const target = preferredAccent.toLowerCase();
  let score = 0;

  if (lang === target) score += 100;
  else if (lang === 'en-gb' || lang === 'en-us') score += 60;
  else if (lang.startsWith('en-')) score += 40;
  else if (lang === 'en') score += 20;

  const label = `${voice.name} ${voice.voiceURI}`;
  for (let i = 0; i < QUALITY_PATTERNS.length; i++) {
    if (QUALITY_PATTERNS[i].test(label)) {
      score += 30 - i;
      break;
    }
  }

  if (voice.localService) score += 2;
  return score;
}

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getEnglishVoices(
  preferredAccent: AccentOption = 'en-GB',
): SpeechSynthesisVoice[] {
  if (!isTtsSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices
    .filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('en'))
    .sort(
      (a, b) =>
        scoreVoice(b, preferredAccent) - scoreVoice(a, preferredAccent),
    );
}

export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  preferredAccent: AccentOption,
  selectedVoiceUri?: string,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  if (selectedVoiceUri) {
    const exact = voices.find((v) => v.voiceURI === selectedVoiceUri);
    if (exact) return exact;
  }
  const sorted = [...voices].sort(
    (a, b) => scoreVoice(b, preferredAccent) - scoreVoice(a, preferredAccent),
  );
  return sorted[0] ?? null;
}

// Singleton audio element for mobile/iOS Safari playback unlocking
let sharedAudio: HTMLAudioElement | null = null;
let audioUnlocked = false;
let activeSessionId = 0;
let activeAbortController: AbortController | null = null;

const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return null;
  }
  if (!sharedAudio) {
    const el = new Audio();
    el.setAttribute('playsinline', 'true');
    el.preload = 'auto';
    sharedAudio = el;
  }
  return sharedAudio;
}

export function primeAudioPlayback(): void {
  if (audioUnlocked) return;
  const el = getSharedAudio();
  if (!el) return;
  audioUnlocked = true;
  try {
    el.src = SILENT_WAV_DATA_URL;
    el.volume = 0;
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        el.pause();
        el.volume = 1;
      }).catch(() => {
        audioUnlocked = false;
        el.volume = 1;
      });
    } else {
      el.volume = 1;
    }
  } catch {
    audioUnlocked = false;
    el.volume = 1;
  }
}

function splitTextForGroq(text: string, maxLen = 185): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.match(/[^.!?]+[.!?]*/g) ?? [clean];
  const chunks: string[] = [];
  let current = '';

  const pushPiece = (piece: string) => {
    const trimmed = piece.trim();
    if (!trimmed) return;
    if (trimmed.length <= maxLen) {
      if (!current) {
        current = trimmed;
      } else if (`${current} ${trimmed}`.length <= maxLen) {
        current = `${current} ${trimmed}`;
      } else {
        chunks.push(current);
        current = trimmed;
      }
      return;
    }

    const subParts = trimmed.split(/(?<=,)\s+/);
    for (const sub of subParts) {
      if (sub.length <= maxLen) {
        pushPiece(sub);
      } else {
        const words = sub.split(' ');
        for (const word of words) {
          if (!word) continue;
          if (!current) {
            current = word.slice(0, maxLen);
          } else if (`${current} ${word}`.length <= maxLen) {
            current = `${current} ${word}`;
          } else {
            chunks.push(current);
            current = word.slice(0, maxLen);
          }
        }
      }
    }
  };

  for (const s of sentences) {
    pushPiece(s);
  }
  if (current) chunks.push(current);
  return chunks;
}

function pcm16Base64ToWavBlob(base64: string, sampleRate: number): Blob {
  const binary = atob(base64);
  const pcmLen = binary.length;
  const pcm = new Uint8Array(pcmLen);
  for (let i = 0; i < pcmLen; i++) {
    pcm[i] = binary.charCodeAt(i);
  }

  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmLen, true);

  return new Blob([header, pcm], { type: 'audio/wav' });
}

function classifyQuotaError(
  status: number,
  bodyText: string,
  retryAfterHeader: string | null,
): { scope: QuotaScope; retryAfterMs: number } {
  const isQuota =
    status === 429 ||
    /rate[_\s-]?limit|quota|limit exceeded|too many requests|resource_exhausted/i.test(
      bodyText,
    );
  if (!isQuota) return { scope: 'none', retryAfterMs: 0 };

  let retryAfterMs = 0;
  if (retryAfterHeader) {
    const secs = parseFloat(retryAfterHeader);
    if (!Number.isNaN(secs) && secs > 0) {
      retryAfterMs = Math.min(Math.ceil(secs * 1000), DAY_COOLDOWN_MS);
    }
  }

  const isDaily =
    /per[_\s-]?day|\btpd\b|\brpd\b|daily|day limit|tokens per day|requests per day/i.test(
      bodyText,
    ) || retryAfterMs > 180_000;

  return {
    scope: isDaily ? 'day' : 'minute',
    retryAfterMs,
  };
}

async function fetchGroqChunkBlob(
  chunk: string,
  voice: GroqVoiceId,
  groqApiKey: string,
  signal: AbortSignal,
): Promise<Blob> {
  const useProxy = !groqApiKey.trim() && isProxyConfigured();
  let response: Response;

  try {
    if (useProxy) {
      response = await fetch(PROXY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'tts-groq', input: chunk, voice }),
        signal,
      });
    } else {
      response = await fetch('https://api.groq.com/openai/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqApiKey.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'canopylabs/orpheus-v1-english',
          voice,
          input: chunk,
          response_format: 'wav',
        }),
        signal,
      });
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new TtsProviderError('Groq-Stimme konnte nicht erreicht werden.');
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const { scope, retryAfterMs } = classifyQuotaError(
      response.status,
      errText,
      response.headers.get('retry-after'),
    );
    throw new TtsProviderError(
      `Groq-Stimme Fehler (${response.status})`,
      scope,
      retryAfterMs,
    );
  }

  return response.blob();
}

async function fetchGeminiAudioBlob(
  text: string,
  voice: GeminiVoiceId,
  geminiApiKey: string,
  signal: AbortSignal,
): Promise<Blob> {
  const useProxy = !geminiApiKey.trim() && isProxyConfigured();
  let response: Response;

  try {
    if (useProxy) {
      response = await fetch(PROXY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'tts-gemini', text, voice }),
        signal,
      });
    } else {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(
        geminiApiKey.trim(),
      )}`;
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voice },
              },
            },
          },
        }),
        signal,
      });
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new TtsProviderError('Gemini-Stimme konnte nicht erreicht werden.');
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const { scope, retryAfterMs } = classifyQuotaError(
      response.status,
      errText,
      response.headers.get('retry-after'),
    );
    throw new TtsProviderError(
      `Gemini-Stimme Fehler (${response.status})`,
      scope,
      retryAfterMs,
    );
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };

  const part = data.candidates?.[0]?.content?.parts?.find(
    (p) => p.inlineData?.data,
  )?.inlineData;

  if (!part?.data) {
    throw new TtsProviderError('Gemini hat keine Audiodatei zurückgegeben.');
  }

  const mime = part.mimeType ?? 'audio/L16;codec=pcm;rate=24000';
  const rateMatch = mime.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;

  if (/audio\/(wav|mpeg|mp3|ogg|webm|mp4)/i.test(mime)) {
    const bin = atob(part.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  return pcm16Base64ToWavBlob(part.data, sampleRate);
}

function playSingleAudioUrl(
  url: string,
  rate: number,
  sessionId: number,
  onFirstPlay?: () => void,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (sessionId !== activeSessionId) {
      resolve();
      return;
    }

    const el = getSharedAudio();
    if (!el) {
      reject(new TtsProviderError('Audio-Wiedergabe nicht verfügbar.'));
      return;
    }

    const cleanup = () => {
      el.removeEventListener('ended', handleEnded);
      el.removeEventListener('error', handleError);
      el.removeEventListener('playing', handlePlaying);
    };

    const handleEnded = () => {
      cleanup();
      resolve();
    };

    const handleError = () => {
      cleanup();
      reject(
        new TtsProviderError('Audiodatei konnte nicht abgespielt werden.'),
      );
    };

    const handlePlaying = () => {
      if (sessionId === activeSessionId) {
        onFirstPlay?.();
      }
    };

    el.addEventListener('ended', handleEnded, { once: true });
    el.addEventListener('error', handleError, { once: true });
    el.addEventListener('playing', handlePlaying, { once: true });

    el.volume = 1;
    el.src = url;
    el.playbackRate = Math.max(0.65, Math.min(1.35, rate));

    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        cleanup();
        reject(
          new TtsProviderError(
            err instanceof Error
              ? err.message
              : 'Audio konnte nicht automatisch gestartet werden.',
          ),
        );
      });
    }
  });
}

async function playWithGroq(
  text: string,
  options: SpeakOptions,
  sessionId: number,
  signal: AbortSignal,
  preloadedUrls?: string[] | null,
): Promise<void> {
  const cacheKey = `groq-${options.groqVoice}-${hashText(text)}`;
  const cached = preloadedUrls ?? (await loadCachedUrls(cacheKey));
  let hasStarted = false;

  const markPlaying = () => {
    if (!hasStarted && sessionId === activeSessionId) {
      hasStarted = true;
      options.onStart?.();
    }
  };

  if (cached && cached.length > 0) {
    for (const url of cached) {
      if (sessionId !== activeSessionId) return;
      await playSingleAudioUrl(url, options.rate, sessionId, markPlaying);
    }
    return;
  }

  options.onLoading?.();
  const chunks = splitTextForGroq(text, 185);
  if (chunks.length === 0) return;

  const firstBlob = await fetchGroqChunkBlob(
    chunks[0],
    options.groqVoice,
    options.groqApiKey,
    signal,
  );
  if (sessionId !== activeSessionId) return;

  const blobs: Blob[] = [firstBlob];
  const tempFirstUrl = URL.createObjectURL(firstBlob);

  // Prefetch remaining chunks in parallel while playing chunk 0
  const remainingBlobPromises = chunks.slice(1).map((chunk) =>
    fetchGroqChunkBlob(chunk, options.groqVoice, options.groqApiKey, signal),
  );
  remainingBlobPromises.forEach((p) => p.catch(() => {}));

  try {
    await playSingleAudioUrl(tempFirstUrl, options.rate, sessionId, markPlaying);
  } finally {
    URL.revokeObjectURL(tempFirstUrl);
  }

  for (const promise of remainingBlobPromises) {
    if (sessionId !== activeSessionId) return;
    const nextBlob = await promise;
    if (sessionId !== activeSessionId) return;
    blobs.push(nextBlob);
    const tempUrl = URL.createObjectURL(nextBlob);
    try {
      await playSingleAudioUrl(tempUrl, options.rate, sessionId, markPlaying);
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  }

  if (blobs.length === chunks.length) {
    const totalChars = chunks.reduce((sum, c) => sum + c.length, 0);
    const { shouldWarnSwitch } = recordGroqTtsUsage(totalChars, chunks.length);
    if (shouldWarnSwitch) {
      options.onNotice?.(
        'Hinweis: In ca. 2 Min. wechselt die Stimme automatisch von Groq zu Google Gemini.',
      );
    }
    await saveBlobsToCache(cacheKey, blobs);
  }
}

async function playWithGemini(
  text: string,
  options: SpeakOptions,
  sessionId: number,
  signal: AbortSignal,
  preloadedUrls?: string[] | null,
): Promise<void> {
  const cacheKey = `gemini-${options.geminiVoice}-${hashText(text)}`;
  let urls = preloadedUrls ?? (await loadCachedUrls(cacheKey));

  if (!urls || urls.length === 0) {
    options.onLoading?.();
    const blob = await fetchGeminiAudioBlob(
      text,
      options.geminiVoice,
      options.geminiApiKey,
      signal,
    );
    if (sessionId !== activeSessionId) return;
    const { shouldWarnSwitch } = recordGeminiTtsUsage();
    if (shouldWarnSwitch) {
      options.onNotice?.(
        'Hinweis: In ca. 2 Min. wechselt die Stimme automatisch von Google Gemini zu Groq.',
      );
    }
    urls = await saveBlobsToCache(cacheKey, [blob]);
  }

  if (sessionId !== activeSessionId || !urls[0]) return;
  let hasStarted = false;
  await playSingleAudioUrl(urls[0], options.rate, sessionId, () => {
    if (!hasStarted && sessionId === activeSessionId) {
      hasStarted = true;
      options.onStart?.();
    }
  });
}

function playWithBrowser(
  text: string,
  options: SpeakOptions,
  sessionId: number,
): Promise<void> {
  return new Promise<void>((resolve) => {
    if (!isTtsSupported()) {
      options.onError?.(
        'Sprachausgabe wird von diesem Browser nicht unterstützt.',
      );
      resolve();
      return;
    }

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      resolve();
    };

    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const englishVoices = getEnglishVoices(options.accent);
    const voice = pickBestVoice(
      englishVoices,
      options.accent,
      options.voiceUri,
    );

    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = options.accent;
    }

    utterance.rate = Math.max(0.6, Math.min(1.4, options.rate));
    utterance.pitch = 1.0;

    utterance.onstart = () => {
      if (sessionId === activeSessionId && !finished) {
        options.onStart?.();
      }
    };
    utterance.onend = () => finish();
    utterance.onerror = (event) => {
      if (event.error !== 'canceled' && event.error !== 'interrupted') {
        options.onError?.('Sprachausgabe konnte nicht abgespielt werden.');
      }
      finish();
    };

    window.setTimeout(() => {
      if (finished || sessionId !== activeSessionId) {
        finish();
        return;
      }
      try {
        window.speechSynthesis.speak(utterance);
        if (!window.speechSynthesis.speaking && sessionId === activeSessionId) {
          options.onStart?.();
        }
      } catch {
        options.onError?.('Sprachausgabe konnte nicht gestartet werden.');
        finish();
      }
    }, 40);
  });
}

export function stopSpeaking(): void {
  activeSessionId += 1;
  activeAbortController?.abort();
  activeAbortController = null;

  if (sharedAudio) {
    try {
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    } catch {
      // ignore
    }
  }

  if (isTtsSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakText(text: string, options: SpeakOptions): () => void {
  stopSpeaking();

  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (!trimmed) {
    options.onEnd?.();
    return () => {};
  }

  if (options.bypassCooldown) {
    clearProviderCooldown();
  }

  const sessionId = activeSessionId;
  const controller = new AbortController();
  activeAbortController = controller;

  const hasGroq = options.groqApiKey.trim().length > 0 || isProxyConfigured();
  const hasGemini =
    options.geminiApiKey.trim().length > 0 || isProxyConfigured();

  const run = async () => {
    const finish = () => {
      if (sessionId === activeSessionId) {
        activeAbortController = null;
        options.onEnd?.();
      }
    };

    // Fast path: even if preferred provider is in quota cooldown, cached clips on disk still play for 0 quota!
    if (options.provider === 'groq' && hasGroq) {
      const cached = await loadCachedUrls(
        `groq-${options.groqVoice}-${hashText(trimmed)}`,
      );
      if (cached && cached.length > 0) {
        try {
          await playWithGroq(
            trimmed,
            options,
            sessionId,
            controller.signal,
            cached,
          );
          finish();
          return;
        } catch {
          // continue into normal fallback plan
        }
      }
    } else if (options.provider === 'gemini' && hasGemini) {
      const cached = await loadCachedUrls(
        `gemini-${options.geminiVoice}-${hashText(trimmed)}`,
      );
      if (cached && cached.length > 0) {
        try {
          await playWithGemini(
            trimmed,
            options,
            sessionId,
            controller.signal,
            cached,
          );
          finish();
          return;
        } catch {
          // continue into normal fallback plan
        }
      }
    }

    // Build provider execution plan skipping providers currently in quota cooldown
    const candidates: TtsProvider[] = [];
    if (options.provider === 'browser') {
      candidates.push('browser');
    } else if (options.provider === 'groq') {
      if (hasGroq && !getActiveCooldown('groq')) candidates.push('groq');
      if (hasGemini && !getActiveCooldown('gemini')) candidates.push('gemini');
      // If both AI providers were in cooldown, still retry the secondary or browser
      candidates.push('browser');
    } else {
      if (hasGemini && !getActiveCooldown('gemini')) candidates.push('gemini');
      if (hasGroq && !getActiveCooldown('groq')) candidates.push('groq');
      candidates.push('browser');
    }

    let previousFailed: { provider: TtsProvider; scope: QuotaScope } | null =
      null;

    for (const provider of candidates) {
      if (sessionId !== activeSessionId) return;

      if (previousFailed) {
        if (previousFailed.provider === 'groq' && provider === 'gemini') {
          options.onNotice?.(
            previousFailed.scope === 'day'
              ? 'Groq-Tageslimit für Stimme erreicht – nutze für heute automatisch die Gemini-Stimme.'
              : previousFailed.scope === 'minute'
                ? 'Groq-Minutenlimit kurz erreicht – wechsle automatisch zur Gemini-Stimme.'
                : 'Groq-Stimme gerade nicht verfügbar – nutze automatisch die Gemini-Stimme.',
          );
        } else if (
          previousFailed.provider === 'gemini' &&
          provider === 'groq'
        ) {
          options.onNotice?.(
            previousFailed.scope === 'day'
              ? 'Gemini-Tageslimit für Stimme erreicht – nutze für heute automatisch die Groq-Stimme.'
              : previousFailed.scope === 'minute'
                ? 'Gemini-Minutenlimit kurz erreicht – wechsle automatisch zur Groq-Stimme.'
                : 'Gemini-Stimme gerade nicht verfügbar – nutze automatisch die Groq-Stimme.',
          );
        } else if (provider === 'browser') {
          options.onNotice?.(
            'KI-Stimmen sind gerade im Limit – nutze vorübergehend die Browser-Stimme.',
          );
        }
      }

      if (provider === 'browser') {
        await playWithBrowser(trimmed, options, sessionId);
        finish();
        return;
      }

      try {
        if (provider === 'groq') {
          await playWithGroq(trimmed, options, sessionId, controller.signal);
        } else {
          await playWithGemini(trimmed, options, sessionId, controller.signal);
        }
        finish();
        return;
      } catch (err) {
        if (
          sessionId !== activeSessionId ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        const ttsErr =
          err instanceof TtsProviderError
            ? err
            : new TtsProviderError('Stimme fehlgeschlagen.');
        recordProviderCooldown(provider, ttsErr);
        previousFailed = {
          provider,
          scope: ttsErr.quotaScope,
        };
      }
    }

    finish();
  };

  void run();

  return () => {
    if (sessionId === activeSessionId) {
      stopSpeaking();
    }
  };
}
