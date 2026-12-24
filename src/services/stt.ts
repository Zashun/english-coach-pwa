import type { AccentOption } from '../types';
import { isProxyConfigured, PROXY_URL } from './proxy';

// Local minimal types for Web Speech API (not present in all TypeScript lib builds)
interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isWebSpeechSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined'
  );
}

function pickAudioMimeType(): { mimeType: string; extension: string } {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
    return { mimeType: '', extension: 'webm' };
  }
  const candidates: Array<{ mimeType: string; extension: string }> = [
    { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
    { mimeType: 'audio/webm', extension: 'webm' },
    { mimeType: 'audio/mp4', extension: 'm4a' },
    { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', extension: 'webm' };
}

export interface SttStartOptions {
  groqApiKey: string;
  accent: AccentOption;
  onInterim?: (text: string) => void;
  onEngineResolved?: (engine: 'groq' | 'browser') => void;
}

// Common Whisper hallucinations on near-silent clips
const WHISPER_HALLUCINATION_RE =
  /^(thank you\.?|thanks for watching\.?|you\.?|bye\.?|subtitles by .*)$/i;

async function transcribeWithGroq(
  blob: Blob,
  extension: string,
  apiKey: string,
): Promise<string> {
  const useProxy = !apiKey.trim() && isProxyConfigured();
  const formData = new FormData();
  const file = new File([blob], `recording.${extension}`, {
    type: blob.type || `audio/${extension}`,
  });
  formData.append('file', file);

  let response: Response;
  try {
    if (useProxy) {
      formData.append('action', 'stt');
      response = await fetch(PROXY_URL, {
        method: 'POST',
        body: formData,
      });
    } else {
      formData.append('model', 'whisper-large-v3-turbo');
      formData.append('language', 'en');
      formData.append('response_format', 'json');
      formData.append('temperature', '0');
      response = await fetch(
        'https://api.groq.com/openai/v1/audio/transcriptions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey.trim()}`,
          },
          body: formData,
        },
      );
    }
  } catch {
    throw new Error(
      'Groq konnte nicht erreicht werden. Prüfe deine Internetverbindung.',
    );
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Der Groq-API-Key scheint ungültig zu sein. Bitte in den Einstellungen prüfen.',
      );
    }
    if (response.status === 429) {
      throw new Error(
        'Das kostenlose Groq-Limit ist kurzzeitig erreicht. Bitte einen Moment warten.',
      );
    }
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Groq-Fehler (${response.status})${errText ? `: ${errText.slice(0, 140)}` : ''}`,
    );
  }

  const data = (await response.json()) as { text?: string };
  return (data.text ?? '').trim();
}

export class SpeechRecorder {
  private mode: 'groq' | 'browser' | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private extension = 'webm';
  private startedAt = 0;
  private groqApiKey = '';

  // Lightweight local RMS voice monitor to prevent silent uploads
  private audioContext: AudioContext | null = null;
  private levelTimer: number | null = null;
  private peakRms = 0;
  private sampledFrames = 0;

  private recognition: SpeechRecognitionLike | null = null;
  private finalTranscript = '';
  private interimTranscript = '';
  private browserError: string | null = null;
  private browserStoppedPromise: Promise<void> | null = null;
  private resolveBrowserStop: (() => void) | null = null;

  async start(options: SttStartOptions): Promise<'groq' | 'browser'> {
    this.cancel();
    const trimmedGroq = options.groqApiKey.trim();
    const canUseGroq = trimmedGroq.length > 0 || isProxyConfigured();

    if (canUseGroq) {
      if (!isMediaRecorderSupported()) {
        throw new Error(
          'Dieser Browser unterstützt keine Audioaufnahme. Bitte einen aktuellen Browser verwenden oder Text eingeben.',
        );
      }
      this.mode = 'groq';
      this.groqApiKey = trimmedGroq;
      this.chunks = [];

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          throw new Error(
            'Mikrofonzugriff wurde verweigert. Bitte erlaube das Mikrofon in deinen Browser-Einstellungen.',
          );
        }
        throw new Error(
          'Mikrofon konnte nicht gestartet werden. Prüfe, ob ein Mikrofon verfügbar ist.',
        );
      }

      this.mediaStream = stream;
      this.startAudioLevelMonitor(stream);

      const chosen = pickAudioMimeType();
      this.extension = chosen.extension;

      // 24 kbps wideband voice bitrate reduces upload size ~75% with zero Whisper quality loss
      let recorder: MediaRecorder;
      try {
        const recorderOpts: MediaRecorderOptions = {
          audioBitsPerSecond: 24_000,
        };
        if (chosen.mimeType) {
          recorderOpts.mimeType = chosen.mimeType;
        }
        recorder = new MediaRecorder(stream, recorderOpts);
      } catch {
        recorder = chosen.mimeType
          ? new MediaRecorder(stream, { mimeType: chosen.mimeType })
          : new MediaRecorder(stream);
      }

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.chunks.push(event.data);
        }
      };

      this.mediaRecorder = recorder;
      this.startedAt = Date.now();
      recorder.start();
      options.onEngineResolved?.('groq');
      return 'groq';
    }

    // Fallback: Browser Web Speech API
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      throw new Error(
        'Dein Browser unterstützt keine integrierte Spracherkennung. Trage in den Einstellungen einen kostenlosen Groq-Key ein oder nutze die Tastatur.',
      );
    }

    this.mode = 'browser';
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.browserError = null;
    this.startedAt = Date.now();

    const recognition = new Ctor();
    recognition.lang = options.accent;
    recognition.continuous = true;
    recognition.interimResults = true;

    this.browserStoppedPromise = new Promise<void>((resolve) => {
      this.resolveBrowserStop = resolve;
    });

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          this.finalTranscript += `${text} `;
        } else {
          interim += text;
        }
      }
      this.interimTranscript = interim;
      options.onInterim?.(`${this.finalTranscript}${interim}`.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') {
        return;
      }
      if (
        event.error === 'not-allowed' ||
        event.error === 'service-not-allowed'
      ) {
        this.browserError =
          'Mikrofonzugriff wurde verweigert. Bitte erlaube das Mikrofon im Browser.';
      } else if (event.error === 'network') {
        this.browserError =
          'Spracherkennung im Browser meldet einen Netzwerkfehler. Ein kostenloser Groq-Key ist oft stabiler.';
      } else {
        this.browserError = `Spracherkennung fehlgeschlagen (${event.error}).`;
      }
    };

    recognition.onend = () => {
      this.resolveBrowserStop?.();
      this.resolveBrowserStop = null;
    };

    this.recognition = recognition;
    try {
      recognition.start();
    } catch {
      this.cancel();
      throw new Error('Spracherkennung konnte nicht gestartet werden.');
    }

    options.onEngineResolved?.('browser');
    return 'browser';
  }

  async stop(): Promise<string> {
    if (this.mode === 'groq') {
      const recorder = this.mediaRecorder;
      const stream = this.mediaStream;
      const durationMs = Date.now() - this.startedAt;
      const peakRms = this.peakRms;
      const sampledFrames = this.sampledFrames;

      this.stopAudioLevelMonitor();

      if (!recorder) {
        this.cleanupTracks(stream);
        return '';
      }

      const blob = await new Promise<Blob>((resolve) => {
        const handleStop = () => {
          const type = recorder.mimeType || `audio/${this.extension}`;
          resolve(new Blob(this.chunks, { type }));
        };
        recorder.addEventListener('stop', handleStop, { once: true });
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          handleStop();
        }
      });

      this.cleanupTracks(stream);
      this.mediaRecorder = null;
      this.mediaStream = null;
      this.mode = null;

      if (durationMs < 350 || blob.size < 450) {
        throw new Error(
          'Die Aufnahme war zu kurz. Bitte sprich einen ganzen Satz und tippe danach auf Stopp.',
        );
      }

      // Only gate on silence when the analyser actually produced non-zero hardware samples
      if (sampledFrames >= 4 && peakRms > 0 && peakRms < 0.0075) {
        throw new Error(
          'Ich habe keine Stimme gehört. Bitte sprich etwas lauter ins Mikrofon.',
        );
      }

      const text = await transcribeWithGroq(
        blob,
        this.extension,
        this.groqApiKey,
      );

      if (
        !text ||
        (peakRms > 0 && peakRms < 0.014 && WHISPER_HALLUCINATION_RE.test(text))
      ) {
        throw new Error(
          'Ich habe leider nichts verstanden. Bitte versuche es noch einmal.',
        );
      }
      return text;
    }

    if (this.mode === 'browser') {
      const recognition = this.recognition;
      const waitPromise = this.browserStoppedPromise;

      if (recognition) {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
      }

      if (waitPromise) {
        await Promise.race([
          waitPromise,
          new Promise<void>((resolve) => setTimeout(resolve, 1800)),
        ]);
      }

      const combined = `${this.finalTranscript} ${this.interimTranscript}`.trim();
      const err = this.browserError;

      this.recognition = null;
      this.browserStoppedPromise = null;
      this.resolveBrowserStop = null;
      this.mode = null;

      if (err && !combined) {
        throw new Error(err);
      }
      if (!combined) {
        throw new Error(
          'Ich habe leider nichts verstanden. Bitte versuche es noch einmal.',
        );
      }
      return combined;
    }

    return '';
  }

  cancel(): void {
    this.stopAudioLevelMonitor();
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.cleanupTracks(this.mediaStream);
    this.mediaRecorder = null;
    this.mediaStream = null;
    this.chunks = [];

    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    this.resolveBrowserStop?.();
    this.resolveBrowserStop = null;
    this.browserStoppedPromise = null;
    this.mode = null;
  }

  private startAudioLevelMonitor(stream: MediaStream): void {
    this.stopAudioLevelMonitor();
    this.peakRms = 0;
    this.sampledFrames = 0;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const buffer = new Float32Array(analyser.fftSize);
      this.audioContext = ctx;

      this.levelTimer = window.setInterval(() => {
        try {
          analyser.getFloatTimeDomainData(buffer);
          let sumSq = 0;
          for (let i = 0; i < buffer.length; i++) {
            sumSq += buffer[i] * buffer[i];
          }
          const rms = Math.sqrt(sumSq / buffer.length);
          this.sampledFrames += 1;
          if (rms > this.peakRms) {
            this.peakRms = rms;
          }
        } catch {
          // ignore sampling errors
        }
      }, 90);
    } catch {
      // If AudioContext monitoring isn't supported, recording still works normally
    }
  }

  private stopAudioLevelMonitor(): void {
    if (this.levelTimer !== null) {
      window.clearInterval(this.levelTimer);
      this.levelTimer = null;
    }
    if (this.audioContext) {
      try {
        void this.audioContext.close();
      } catch {
        // ignore
      }
      this.audioContext = null;
    }
  }

  private cleanupTracks(stream: MediaStream | null): void {
    if (!stream) return;
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore
      }
    });
  }
}
