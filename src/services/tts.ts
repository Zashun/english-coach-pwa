import type { AccentOption } from '../types';

export interface SpeakOptions {
  accent: AccentOption;
  voiceUri?: string;
  rate: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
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

function scoreVoice(voice: SpeechSynthesisVoice, preferredAccent: AccentOption): number {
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

export function getEnglishVoices(preferredAccent: AccentOption = 'en-GB'): SpeechSynthesisVoice[] {
  if (!isTtsSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices
    .filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('en'))
    .sort((a, b) => scoreVoice(b, preferredAccent) - scoreVoice(a, preferredAccent));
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

export function stopSpeaking(): void {
  if (!isTtsSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakText(text: string, options: SpeakOptions): () => void {
  if (!isTtsSupported()) {
    options.onError?.('Sprachausgabe wird von diesem Browser nicht unterstützt.');
    options.onEnd?.();
    return () => {};
  }

  const trimmed = text.trim();
  if (!trimmed) {
    options.onEnd?.();
    return () => {};
  }

  let finished = false;
  const finish = (cb?: () => void) => {
    if (finished) return;
    finished = true;
    cb?.();
  };

  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  const utterance = new SpeechSynthesisUtterance(trimmed);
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
    if (!finished) options.onStart?.();
  };

  utterance.onend = () => {
    finish(options.onEnd);
  };

  utterance.onerror = (event) => {
    // 'canceled' and 'interrupted' happen normally when user taps stop or speaks over TTS
    if (event.error === 'canceled' || event.error === 'interrupted') {
      finish(options.onEnd);
      return;
    }
    finish(() => {
      options.onError?.('Sprachausgabe konnte nicht abgespielt werden.');
      options.onEnd?.();
    });
  };

  // Small delay helps iOS/Safari recover cleanly after cancel()
  const timer = window.setTimeout(() => {
    if (finished) return;
    try {
      window.speechSynthesis.speak(utterance);
      // Fallback in case a browser never fires onstart
      if (!window.speechSynthesis.speaking && !finished) {
        options.onStart?.();
      }
    } catch {
      finish(() => {
        options.onError?.('Sprachausgabe konnte nicht gestartet werden.');
        options.onEnd?.();
      });
    }
  }, 40);

  return () => {
    window.clearTimeout(timer);
    if (!finished) {
      finished = true;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  };
}
