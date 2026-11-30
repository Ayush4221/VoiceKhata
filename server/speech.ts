import { Fault } from './ledger.ts';

const whisperUrl = process.env.WHISPER_URL?.trim();
const groqKey = process.env.GROQ_API_KEY?.trim();
const sarvamKey = process.env.SARVAM_API_KEY?.trim();
const provider = groqKey ? 'groq' : whisperUrl ? 'whisper' : sarvamKey ? 'sarvam' : null;
let localTranscriptionRunning = false;

export const speechCapabilities = {speech: provider !== null, speechProvider: provider};

function transcript(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Fault(422, 'Kuch suna nahi. Dobara boliye.');
  }
  return value.trim();
}

function audioForm(audio: Blob) {
  const extension = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('wav') ? 'wav' : 'webm';
  const form = new FormData();
  form.set('file', audio, 'recording.' + extension);
  return form;
}

async function transcribeLocal(audio: Blob, marathi: boolean) {
  if (!whisperUrl) throw new Fault(503, 'Local speech is unavailable. Try again or type a command.');
  if (localTranscriptionRunning) throw new Fault(429, 'Local speech is busy. Try again in a moment.');
  const form = audioForm(audio);
  form.set('language', marathi ? 'mr' : 'hi');
  form.set('response_format', 'json');
  localTranscriptionRunning = true;
  try {
    const response = await fetch(whisperUrl, {
      method: 'POST', body: form, redirect: 'error', signal: AbortSignal.timeout(45_000)
    });
    if (!response.ok) {
      if (response.status === 400 || response.status === 422) throw new Fault(422, 'Could not read the recording. Try speaking again.');
      throw new Fault(503, 'Local speech is unavailable. Try again or type a command.');
    }
    return transcript((await response.json()).text);
  } catch (error) {
    if (error instanceof Fault) throw error;
    throw new Fault(503, 'Local speech is unavailable. Try again or type a command.');
  } finally {
    localTranscriptionRunning = false;
  }
}

async function transcribeSarvam(audio: Blob, marathi: boolean) {
  if (!sarvamKey) throw new Fault(503, 'Cloud microphone unavailable. Use the typed input.');
  const form = audioForm(audio);
  form.set('model', 'saaras:v4');
  form.set('mode', marathi ? 'transcribe' : 'translit');
  form.set('language_code', marathi ? 'mr-IN' : 'hi-IN');
  try {
    const response = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST', headers: {'api-subscription-key': sarvamKey},
      body: form, redirect: 'error', signal: AbortSignal.timeout(10_000)
    });
    if (response.status === 402) throw new Fault(402, 'Sarvam is out of credits. Add credits or use the typed input.');
    if (!response.ok) throw new Fault(503, 'Speech service unavailable. Try again or type.');
    return transcript((await response.json()).transcript);
  } catch (error) {
    if (error instanceof Fault) throw error;
    throw new Fault(503, 'Speech service unavailable. Try again or type.');
  }
}

async function transcribeGroq(audio: Blob, marathi: boolean) {
  const form = audioForm(audio);
  form.set('model', 'whisper-large-v3');
  form.set('language', marathi ? 'mr' : 'hi');
  form.set('response_format', 'json');
  form.set('temperature', '0');
  try {
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST', headers: {Authorization: `Bearer ${groqKey}`},
      body: form, redirect: 'error', signal: AbortSignal.timeout(10_000)
    });
    if (response.status === 429) throw new Fault(429, 'Groq speech limit reached. Wait a moment or type the command.');
    if (response.status === 400 || response.status === 422) throw new Fault(422, 'Could not read the recording. Try speaking again.');
    if (!response.ok) throw new Fault(503, 'Groq speech is unavailable. Try again or type a command.');
    return transcript((await response.json()).text);
  } catch (error) {
    if (error instanceof Fault) throw error;
    throw new Fault(503, 'Groq speech is unavailable. Try again or type a command.');
  }
}

export async function transcribeSpeech(audio: Blob, marathi: boolean) {
  if (provider === 'groq') {
    try {
      return {text: await transcribeGroq(audio, marathi), transcriptionProvider: 'groq'};
    } catch (error) {
      if (!whisperUrl || !(error instanceof Fault) || (error.status !== 429 && error.status !== 503)) throw error;
    }
  }
  if (whisperUrl) return {text: await transcribeLocal(audio, marathi), transcriptionProvider: 'whisper'};
  if (provider === 'sarvam') return {text: await transcribeSarvam(audio, marathi), transcriptionProvider: 'sarvam'};
  throw new Fault(503, 'Speech recording unavailable. Use the typed input.');
}
