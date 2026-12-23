import type {
  AccentOption,
  AppSettings,
  GeminiVoiceId,
  GroqVoiceId,
  TtsProvider,
} from '../types';
import { isProxyConfigured, PROXY_URL } from './proxy';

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
    'onLoading' | 'onStart' | 'onEnd' | 'onNotice' | 'onError'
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

class TtsProviderError extends Error {
  readonly isQuota: boolean;
  constructor(message: string, isQuota = false) {
    super(message);
    this.name = 'TtsProviderError';
    this.isQuota = isQuota;
  }
}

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

// Tiny silent WAV for unlocking playback inside a user gesture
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

/**
 * Call synchronously inside a click/tap handler before async fetches
 * so iOS Safari allows subsequent audio playback.
 */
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

// In-memory LRU audio cache so "Nochmal anhören" replays instantly at 0 API cost
const MAX_CACHE_ENTRIES = 30;
const audioCache = new Map<string, string[]>();

function getCachedUrls(key: string): string[] | undefined {
  const existing = audioCache.get(key);
  if (!existing) return undefined;
  // Refresh LRU order
  audioCache.delete(key);
  audioCache.set(key, existing);
  return existing;
}

function setCachedUrls(key: string, urls: string[]): void {
  const prev = audioCache.get(key);
  if (prev) {
    prev.forEach((u) => URL.revokeObjectURL(u));
    audioCache.delete(key);
  }
  audioCache.set(key, urls);
  while (audioCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldUrls = audioCache.get(oldestKey);
    oldUrls?.forEach((u) => URL.revokeObjectURL(u));
    audioCache.delete(oldestKey);
  }
}

/**
 * Split text into chunks strictly <= maxLen chars (Groq Orpheus limit is 200 chars).
 */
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

    // Fallback: split oversized sentence by commas, then words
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Audio format: PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmLen, true);

  return new Blob([header, pcm], { type: 'audio/wav' });
}

function isQuotaStatus(status: number, bodyText = ''): boolean {
  if (status === 429) return true;
  return /rate[_\s-]?limit|quota|limit exceeded|too many requests/i.test(
    bodyText,
  );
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
    throw new TtsProviderError(
      `Groq-Stimme Fehler (${response.status})`,
      isQuotaStatus(response.status, errText),
    );
  }

  return response.blob();
}

async function fetchGeminiAudioUrl(
  text: string,
  voice: GeminiVoiceId,
  geminiApiKey: string,
  signal: AbortSignal,
): Promise<string> {
  const cacheKey = `gemini:${voice}:${text}`;
  const cached = getCachedUrls(cacheKey);
  if (cached?.[0]) return cached[0];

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
    throw new TtsProviderError(
      `Gemini-Stimme Fehler (${response.status})`,
      isQuotaStatus(response.status, errText),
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

  let blob: Blob;
  if (/audio\/(wav|mpeg|mp3|ogg|webm|mp4)/i.test(mime)) {
    const bin = atob(part.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    blob = new Blob([bytes], { type: mime });
  } else {
    blob = pcm16Base64ToWavBlob(part.data, sampleRate);
  }

  const objectUrl = URL.createObjectURL(blob);
  setCachedUrls(cacheKey, [objectUrl]);
  return objectUrl;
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
      reject(new TtsProviderError('Audiodatei konnte nicht abgespielt werden.'));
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
): Promise<void> {
  const cacheKey = `groq:${options.groqVoice}:${text}`;
  const cached = getCachedUrls(cacheKey);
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

  const chunks = splitTextForGroq(text, 185);
  if (chunks.length === 0) return;

  // Fetch chunk 0 first (if it fails due to 429/terms/network, fallback fires cleanly before playback)
  const createdUrls: string[] = [];
  const firstBlob = await fetchGroqChunkBlob(
    chunks[0],
    options.groqVoice,
    options.groqApiKey,
    signal,
  );
  if (sessionId !== activeSessionId) return;
  createdUrls.push(URL.createObjectURL(firstBlob));

  // Prefetch remaining chunks in parallel while playing chunk 0
  const remainingPromises = chunks.slice(1).map((chunk) =>
    fetchGroqChunkBlob(chunk, options.groqVoice, options.groqApiKey, signal)
      .then((blob) => URL.createObjectURL(blob))
      .catch((err) => {
        throw err;
      }),
  );

  // Prevent unhandled rejection warning if chunk 0 fails or gets aborted
  remainingPromises.forEach((p) => p.catch(() => {}));

  await playSingleAudioUrl(createdUrls[0], options.rate, sessionId, markPlaying);

  for (const promise of remainingPromises) {
    if (sessionId !== activeSessionId) {
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
      return;
    }
    const nextUrl = await promise;
    if (sessionId !== activeSessionId) {
      URL.revokeObjectURL(nextUrl);
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
      return;
    }
    createdUrls.push(nextUrl);
    await playSingleAudioUrl(nextUrl, options.rate, sessionId, markPlaying);
  }

  if (createdUrls.length === chunks.length) {
    setCachedUrls(cacheKey, createdUrls);
  }
}

async function playWithGemini(
  text: string,
  options: SpeakOptions,
  sessionId: number,
  signal: AbortSignal,
): Promise<void> {
  const url = await fetchGeminiAudioUrl(
    text,
    options.geminiVoice,
    options.geminiApiKey,
    signal,
  );
  if (sessionId !== activeSessionId) return;
  let hasStarted = false;
  await playSingleAudioUrl(url, options.rate, sessionId, () => {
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
      options.onError?.('Sprachausgabe wird von diesem Browser nicht unterstützt.');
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
    const voice = pickBestVoice(englishVoices, options.accent, options.voiceUri);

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

  const trimmed = text.trim();
  if (!trimmed) {
    options.onEnd?.();
    return () => {};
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

    // Determine provider attempt order
    const plan: Array<{ provider: TtsProvider; silentIfUnavailable: boolean }> =
      [];

    if (options.provider === 'browser') {
      plan.push({ provider: 'browser', silentIfUnavailable: false });
    } else if (options.provider === 'groq') {
      if (hasGroq) {
        plan.push({ provider: 'groq', silentIfUnavailable: false });
      }
      if (hasGemini) {
        plan.push({ provider: 'gemini', silentIfUnavailable: !hasGroq });
      }
      plan.push({ provider: 'browser', silentIfUnavailable: false });
    } else {
      if (hasGemini) {
        plan.push({ provider: 'gemini', silentIfUnavailable: false });
      }
      if (hasGroq) {
        plan.push({ provider: 'groq', silentIfUnavailable: !hasGemini });
      }
      plan.push({ provider: 'browser', silentIfUnavailable: false });
    }

    let previousFailed: { provider: TtsProvider; isQuota: boolean } | null =
      null;

    for (const step of plan) {
      if (sessionId !== activeSessionId) return;

      if (previousFailed) {
        if (previousFailed.provider === 'groq' && step.provider === 'gemini') {
          options.onNotice?.(
            previousFailed.isQuota
              ? 'Groq-Stimmenlimit erreicht – wechsle automatisch zur Gemini-Stimme.'
              : 'Groq-Stimme gerade nicht verfügbar – nutze automatisch die Gemini-Stimme.',
          );
        } else if (
          previousFailed.provider === 'gemini' &&
          step.provider === 'groq'
        ) {
          options.onNotice?.(
            previousFailed.isQuota
              ? 'Gemini-Stimmenlimit erreicht – wechsle automatisch zur Groq-Stimme.'
              : 'Gemini-Stimme gerade nicht verfügbar – nutze automatisch die Groq-Stimme.',
          );
        } else if (step.provider === 'browser') {
          options.onNotice?.(
            'KI-Stimmen sind gerade ausgelastet – nutze vorübergehend die Browser-Stimme.',
          );
        }
      }

      if (step.provider === 'browser') {
        await playWithBrowser(trimmed, options, sessionId);
        finish();
        return;
      }

      try {
        options.onLoading?.();
        if (step.provider === 'groq') {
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
        previousFailed = {
          provider: step.provider,
          isQuota: err instanceof TtsProviderError ? err.isQuota : false,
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
