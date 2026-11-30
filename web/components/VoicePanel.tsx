import { useState, type CSSProperties } from 'react';
import type { Transactions } from '@/hooks/useTransactions';
import type { useVoiceCapture } from '@/hooks/useVoiceCapture';
import type { Person, SpeechProvider } from '@/lib/api';
import { formText } from '@/lib/ledger';
import { Icon } from './Icon';
import { RecordButton } from './RecordButton';
import { useLanguage } from './LanguageProvider';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { ReviewCard } from './ReviewCard';
import { Input } from './ui/input';

type Capture = ReturnType<typeof useVoiceCapture>;

const providerNotice: Record<SpeechProvider, string> = {
  groq: 'Recordings and transcripts are sent to Groq.',
  whisper: 'Whisper transcribes recordings on the Voice Khata server.',
  sarvam: 'Voice sends short clips to Sarvam for transcription.'
};

function Transcript({text, englishText, editable, busy, onEdit, onRecheck}: {
  text: string;
  englishText: string;
  editable: boolean;
  busy: boolean;
  onEdit: () => void;
  onRecheck: (text: string) => Promise<boolean>;
}) {
  const {t} = useLanguage();
  const [correction, setCorrection] = useState<string | null>(null);
  if (!text) return null;

  return (
    <div className="mb-3">
      <p id="transcript">{t('Heard')} · {text}</p>
      {englishText && <p className="detail" id="english-transcript" lang="en">{t('English meaning')} · {englishText}</p>}
      {editable && (correction === null ? (
        <Button type="button" variant="outline" disabled={busy}
          onClick={() => { onEdit(); setCorrection(text); }}>{t('Edit transcript')}</Button>
      ) : (
        <form className="manual-form" onSubmit={async event => {
          event.preventDefault();
          if (correction.trim() && await onRecheck(correction.trim())) setCorrection(null);
        }}>
          <label htmlFor="transcript-edit">{t('Correct the full command')}</label>
          <Input id="transcript-edit" autoFocus required maxLength={500} value={correction}
            onChange={event => setCorrection(event.currentTarget.value)} />
          <div className="actions">
            <Button disabled={busy}>{t('Check again')}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setCorrection(null)}>{t('Cancel')}</Button>
          </div>
        </form>
      ))}
    </div>
  );
}

function ReminderBox({transactions}: {transactions: Transactions}) {
  const {t} = useLanguage();
  const {reminder} = transactions;
  if (!reminder) return null;
  const body = encodeURIComponent(reminder.text);
  return (
    <div id="reminder-message">
      <p>{reminder.text}</p>
      <div className="actions">
        <Button variant="outline" onClick={async () => {
          try {
            await navigator.clipboard.writeText(reminder.text);
            transactions.setStatus('Message copied.');
          } catch { transactions.setStatus('Could not access the clipboard.'); }
        }}>{t('Copy message')}</Button>
        {reminder.phone && (
          <>
            <Button asChild variant="link"><a target="_blank" rel="noopener noreferrer"
              href={'https://wa.me/' + reminder.phone.slice(1) + '?text=' + body}>{t('Open WhatsApp')}</a></Button>
            <Button asChild variant="link"><a target="_blank" rel="noopener noreferrer"
              href={'sms:' + reminder.phone + '?body=' + body}>{t('Open SMS')}</a></Button>
          </>
        )}
        <Button variant="outline" onClick={transactions.closeReminder}>{t('Close')}</Button>
        {transactions.reminderQueue.length > 0 &&
          <Button variant="outline" onClick={transactions.nextReminder}>{t('Review next reminder')}</Button>}
      </div>
    </div>
  );
}

export function VoicePanel({capture, transactions, quiet, onQuiet, onRepeat, initialStatus, speechProvider, people}: {
  capture: Capture;
  transactions: Transactions;
  quiet: boolean;
  onQuiet: (quiet: boolean) => void;
  onRepeat: () => void;
  initialStatus?: string;
  speechProvider?: SpeechProvider | null;
  people: Person[];
}) {
  const {t} = useLanguage();
  const {busy, status, transcript, englishText, retryClip} = transactions;
  const review = transactions.review?.draft.returnTo === 'account' ? null : transactions.review;
  const micState = capture.listening ? 'listening' : capture.starting ? 'starting' : 'idle';
  const phase = busy ? 'working' : review ? 'review' : micState;
  const phaseCopy = {working: 'Working…', review: 'Review before saving', starting: 'Starting mic…', listening: 'Listening', idle: 'Ready'};
  const statusText = status || initialStatus || (capture.available ?
    'Ready. Start the mic to speak.' : 'Microphone unavailable here. Enter a command or use the forms.');

  return (
    <section id="voice-panel" className="voice" aria-labelledby="voice-title" data-phase={phase}
      style={{'--voice-level': capture.level} as CSSProperties}>
      <div className="voice-capture">
        <div className="voice-copy">
          <div className="voice-head">
            <h2 id="voice-title">{t('Record by voice')}</h2>
            <Badge key={phase} variant="outline" className="voice-phase border-current text-[var(--console-muted)] motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:fade-in-0 duration-200" id="voice-phase">{t(phaseCopy[phase])}</Badge>
          </div>
          <p id="voice-example">{t('voiceExample')}</p>
        </div>
        <div className="signal-stage" data-mic-state={micState} aria-hidden="true">
          <div className="signal-paper"><Icon name="voice" /></div>
          <div className="voice-level" aria-hidden="true">{Array.from({length: 15}, (_, i) => <span key={i} />)}</div>
        </div>
        <div className="record-line">
          <RecordButton state={micState} available={capture.available} onToggle={capture.toggle} />
        </div>
      </div>
      <p id="status" role="status" aria-live="polite" data-echo={Boolean(review?.data?.say === statusText)}>{t(statusText)}</p>
      {retryClip && <Button id="retry-audio" variant="outline" onClick={transactions.retryAudio}>{t('Retry recording')}</Button>}
      <ReminderBox transactions={transactions} />
      <Transcript key={review?.draft.id ?? 'read-only'} text={transcript} englishText={englishText} editable={Boolean(review?.data && !review.draft.returnTo)}
        busy={busy} onEdit={capture.stop} onRecheck={transactions.recheckTranscript} />
      {review && <ReviewCard transactions={transactions} onRepeat={onRepeat} people={people} />}
      <details id="type-panel" open>
        <summary>{t('Type a command')}</summary>
        <form id="typed" onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          if (busy) return;
          const command = formText(new FormData(form), 'command').trim();
          if (!command) return;
          form.reset();
          void transactions.send(command);
        }}>
          <label htmlFor="command">{t('Command')}</label>
          <div className="input-row">
            <Input id="command" name="command" autoComplete="off" maxLength={500} placeholder={t('voiceExample').slice(1, -1)} required />
            <Button id="send" variant="secondary" disabled={busy}>{t('Send')}</Button>
          </div>
        </form>
      </details>
      <details id="voice-options">
        <summary>{t('Microphone settings')}</summary>
        {capture.available && <p id="privacy" className="detail"><span id="privacy-text">
          {capture.providerSpeech && speechProvider ? t(providerNotice[speechProvider]) :
            'Browser speech recognition may send audio to your browser’s speech service.'}
          {' When configured, unclear commands and account nicknames may go to an AI parser.'}
        </span></p>}
        <label className="quiet"><input id="quiet" type="checkbox" checked={quiet} onChange={event => onQuiet(event.currentTarget.checked)} /><span>{t('Quiet mode')}</span></label>
      </details>
    </section>
  );
}
