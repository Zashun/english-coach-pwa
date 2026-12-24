import { translateTextWithGemini } from './gemini';

interface BrowserTranslatorLike {
  availability?(opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }): Promise<string>;
  create(opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }): Promise<{ translate(text: string): Promise<string> }>;
}

const translationCache = new Map<string, string>();

async function tryBrowserTranslator(text: string): Promise<string | null> {
  if (typeof self === 'undefined') return null;
  const api = (self as unknown as { Translator?: BrowserTranslatorLike })
    .Translator;
  if (!api || typeof api.create !== 'function') return null;

  try {
    if (typeof api.availability === 'function') {
      const status = await api.availability({
        sourceLanguage: 'en',
        targetLanguage: 'de',
      });
      if (status === 'unavailable') return null;
    }
    const translator = await api.create({
      sourceLanguage: 'en',
      targetLanguage: 'de',
    });
    const out = await translator.translate(text);
    return out?.trim() || null;
  } catch {
    return null;
  }
}

async function tryMyMemoryTranslate(text: string): Promise<string | null> {
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 480),
    )}&langpair=en|de`;
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string };
    };
    if (data.responseStatus !== 200) return null;
    const translated = data.responseData?.translatedText?.trim();
    if (!translated || translated.toUpperCase().includes('MYMEMORY WARNING')) {
      return null;
    }
    return translated;
  } catch {
    return null;
  }
}

/**
 * Translates an English coach message into natural German:
 * 1. Local browser Translator API (on-device, 0 network)
 * 2. Free keyless MyMemory API (0 Gemini/Groq quota)
 * 3. Gemini Flash Lite fallback only if both fail
 */
export async function translateEnToDe(
  text: string,
  fallback?: { apiKey: string; model?: string },
): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';

  const cached = translationCache.get(clean);
  if (cached) return cached;

  const onDevice = await tryBrowserTranslator(clean);
  if (onDevice) {
    translationCache.set(clean, onDevice);
    return onDevice;
  }

  const freeWeb = await tryMyMemoryTranslate(clean);
  if (freeWeb) {
    translationCache.set(clean, freeWeb);
    return freeWeb;
  }

  if (fallback) {
    const aiTranslated = await translateTextWithGemini({
      apiKey: fallback.apiKey,
      model: fallback.model ?? 'gemini-2.5-flash-lite',
      text: clean,
    });
    translationCache.set(clean, aiTranslated);
    return aiTranslated;
  }

  throw new Error('Übersetzung ist gerade nicht verfügbar.');
}
