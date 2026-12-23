import { useEffect, useState } from 'react';
import type { AccentOption } from '../types';
import { getEnglishVoices, isTtsSupported } from '../services/tts';

export function useVoices(preferredAccent: AccentOption) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getEnglishVoices(preferredAccent),
  );
  const isSupported = isTtsSupported();

  useEffect(() => {
    if (!isSupported) return;

    const update = () => {
      setVoices(getEnglishVoices(preferredAccent));
    };

    update();
    window.speechSynthesis.addEventListener('voiceschanged', update);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', update);
    };
  }, [isSupported, preferredAccent]);

  return { voices, isSupported };
}
