import { useCallback, useEffect, useRef } from 'react';
import { locales, type Language } from '@/copy';

export function useReadback(language: Language, quiet: boolean) {
  const message = useRef('');
  const playback = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    playback.current?.();
    window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => stop, [stop]);

  function say(text: string) {
    message.current = text;
    if (!text || quiet || !window.speechSynthesis) return Promise.resolve();
    stop();
    return new Promise<void>(resolve => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = /[\u0900-\u097f]/.test(text) ? locales[language] : 'hi-IN';
      const voice = speechSynthesis.getVoices().find(item =>
        item.lang.toLowerCase().startsWith(utterance.lang.slice(0, 2)));
      if (voice) utterance.voice = voice;

      const done = () => {
        if (playback.current !== done) return;
        clearTimeout(timer);
        playback.current = null;
        resolve();
      };
      const timer = setTimeout(stop, 12000);
      playback.current = done;
      utterance.onend = done;
      utterance.onerror = done;
      speechSynthesis.speak(utterance);
    });
  }

  return {say, repeat: () => say(message.current), isPlaying: () => playback.current !== null, stop};
}
