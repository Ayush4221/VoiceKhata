import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Language } from '@/copy';

interface Recognition {
  lang: string;
  start(): void;
  abort(): void;
  onresult: ((event: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
  onerror: ((event: {error: string}) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
}

type BrowserRecognition = new () => Recognition;
const speechWindow = window as Window & { SpeechRecognition?: BrowserRecognition; webkitSpeechRecognition?: BrowserRecognition };
const silenceLimitMs = 5000;

export interface AudioClip {value: Blob; durationMs: number}

interface CaptureOptions {
  serverSpeech: boolean;
  enabled: boolean;
  language: Language;
  willPause: () => boolean;
  onText: (text: string) => Promise<boolean>;
  onAudio: (clip: AudioClip) => Promise<boolean>;
  onStatus: (text: string) => void;
}

type ActiveCapture = {
  started: number;
  stream?: MediaStream;
  context?: AudioContext;
  recorder?: MediaRecorder;
  recognizer?: Recognition;
  frame?: number;
  timer?: ReturnType<typeof setTimeout>;
  silenceTimer?: ReturnType<typeof setTimeout>;
};

export function useVoiceCapture(options: CaptureOptions) {
  const [listening, setListening] = useState(false);
  const [starting, setStarting] = useState(false);
  const [level, setLevel] = useState(1);
  const active = useRef<ActiveCapture | null>(null);
  const latest = useRef(options);
  useLayoutEffect(() => { latest.current = options; });

  const BrowserSpeech = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
  const providerSpeech = options.serverSpeech &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof window.MediaRecorder === 'function';
  const available = providerSpeech || Boolean(BrowserSpeech);

  const stop = useCallback(() => {
    const current = active.current;
    if (!current) return;
    active.current = null;
    if (current.frame !== undefined) cancelAnimationFrame(current.frame);
    clearTimeout(current.timer);
    clearTimeout(current.silenceTimer);
    current.recognizer?.abort();
    current.stream?.getTracks().forEach(track => track.stop());
    if (current.recorder?.state === 'recording') current.recorder.stop();
    if (current.context) void current.context.close().catch(() => {});
    setListening(false);
    setStarting(false);
    setLevel(1);
  }, []);

  useEffect(() => {
    function onVisibility() {
      if (document.hidden && active.current) {
        stop();
        latest.current.onStatus('Mic off.');
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, [stop]);

  useEffect(() => {
    if (active.current) stop();
  }, [options.enabled, options.language, stop]);

  const pause = () => {
    stop();
    if (!latest.current.willPause()) latest.current.onStatus('Mic off after 5 seconds of silence.');
  };

  function startBrowser(current: ActiveCapture, Recognizer: BrowserRecognition) {
    const waitForSpeech = () => {
      if (active.current !== current) return;
      clearTimeout(current.silenceTimer);
      current.silenceTimer = setTimeout(pause, silenceLimitMs);
    };
    const listen = () => {
      if (active.current !== current) return;
      const settings = latest.current;
      const now = performance.now();
      if (now - current.started > 120000) return pause();
      if (settings.willPause()) {
        current.timer = setTimeout(listen, 200);
        return;
      }
      let phrase = '';
      let inSpeech = false;
      const recognizer = new Recognizer();
      current.recognizer = recognizer;
      recognizer.lang = settings.language === 'mr' ? 'mr-IN' : 'hi-IN';
      recognizer.onspeechstart = () => {
        if (active.current !== current) return;
        inSpeech = true;
        clearTimeout(current.silenceTimer);
      };
      recognizer.onspeechend = () => { inSpeech = false; waitForSpeech(); };
      recognizer.onresult = event => { phrase = event.results[0][0].transcript; };
      recognizer.onerror = event => {
        if (active.current !== current || event.error === 'no-speech' || event.error === 'aborted') return;
        stop();
        latest.current.onStatus('Browser speech unavailable. Try the form or a typed command.');
      };
      recognizer.onend = () => {
        if (active.current !== current) return;
        if (inSpeech) waitForSpeech();
        if (phrase) {
          void latest.current.onText(phrase).finally(() => {
            if (active.current === current) current.timer = setTimeout(listen, 250);
          });
        } else current.timer = setTimeout(listen, 250);
      };
      try { recognizer.start(); } catch {
        stop();
        latest.current.onStatus('Browser speech could not start.');
      }
    };
    setListening(true);
    latest.current.onStatus('Sun raha hoon. Mic on.');
    waitForSpeech();
    listen();
  }

  async function startServerCapture(current: ActiveCapture) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}});
      if (active.current !== current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      current.stream = stream;
      const context = new AudioContext();
      current.context = context;
      await context.resume();
      if (active.current !== current) return;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
      let speakingAt = 0;
      let loudAt = performance.now();
      let meterAt = 0;
      current.started = loudAt;

      const listen = (now: number) => {
        if (active.current !== current) return;
        const settings = latest.current;
        const waiting = settings.willPause();
        if (now - current.started > 120000) return pause();
        if (!waiting) {
          analyser.getFloatTimeDomainData(data);
          const rms = Math.sqrt(data.reduce((sum, n) => sum + n * n, 0) / data.length);
          if (!reducedMotion.matches && now - meterAt > 60) {
            meterAt = now;
            setLevel(Math.min(1.15, 1 + rms * 2));
          }
          if (rms > .024) {
            loudAt = now;
            if (!current.recorder) {
              const recorder = new MediaRecorder(stream);
              current.recorder = recorder;
              speakingAt = now;
              const chunks: Blob[] = [];
              recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
              recorder.onstop = () => {
                if (active.current !== current) return;
                current.recorder = undefined;
                const durationMs = Math.min(15000, performance.now() - speakingAt);
                if (durationMs > 350 && chunks.length) {
                  void latest.current.onAudio({value: new Blob(chunks, {type: recorder.mimeType}), durationMs});
                }
              };
              recorder.start();
            }
          }
          if (current.recorder?.state === 'recording' && (now - loudAt > 750 || now - speakingAt > 14500)) current.recorder.stop();
        }
        if (!current.recorder && now - loudAt >= silenceLimitMs) return pause();
        current.frame = requestAnimationFrame(listen);
      };
      setStarting(false);
      setListening(true);
      latest.current.onStatus('Sun raha hoon. Mic on.');
      current.frame = requestAnimationFrame(listen);
    } catch {
      if (active.current !== current) return;
      stop();
      latest.current.onStatus('Mic unavailable. Check permission or type a command.');
    }
  }

  function toggle() {
    if (active.current) {
      stop();
      latest.current.onStatus('Mic off.');
    } else if (options.enabled && available) {
      const now = performance.now();
      const current = {started: now};
      active.current = current;
      if (providerSpeech) {
        setStarting(true);
        latest.current.onStatus('Starting mic…');
        void startServerCapture(current);
      }
      else if (BrowserSpeech) startBrowser(current, BrowserSpeech);
    }
  }

  return {available, providerSpeech, starting, listening, level, toggle, stop};
}
