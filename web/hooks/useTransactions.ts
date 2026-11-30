import { useEffect, useRef, useState } from 'react';
import type { Language } from '@/copy';
import { api, errorMessage, errorStatus, type Draft, type Kind, type ManualInput, type Reminder, type ReviewData, type TurnResult } from '@/lib/api';
import { readPending, writePending } from '@/lib/pending';
import type { Page } from '@/navigation';
import type { Ledger } from './useLedger';
import type { AudioClip } from './useVoiceCapture';

const repeats = /^(repeat|phir sunao|dobara sunao)$/i;
const confirms = /^(haan|ha|han|yes|confirm|sahi hai|theek hai|हाँ|हां)[.!?]?$/i;
const entryCommands: Record<Kind, string> = {
  sale: 'credit sale', purchase: 'credit purchase', received: 'payment in', paid: 'payment out'
};

interface Review {
  draft: Draft;
  data: ReviewData | null;
  scroll: boolean;
}

interface TransactionOptions {
  ledger: Ledger;
  language: Language;
  navigate: (page: Page) => void;
  say: (message: string) => Promise<void>;
  repeat: () => Promise<void>;
}

export function useTransactions({ledger, language, navigate, say, repeat}: TransactionOptions) {
  const [review, renderReview] = useState<Review | null>(null);
  const latestReview = useRef<Review | null>(null);
  const [status, setStatus] = useState('');
  const [transcript, setTranscript] = useState('');
  const [englishText, setEnglishText] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{message: string} | null>(null);
  const [stopRequest, setStopRequest] = useState(0);
  const [retryClip, setRetryClip] = useState<AudioClip | null>(null);
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [reminderQueue, setReminderQueue] = useState<string[]>([]);
  const lock = useRef(false);

  useEffect(() => {
    if (!saveNotice) return;
    const timeout = window.setTimeout(() => setSaveNotice(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [saveNotice]);

  function setReview(next: Review | null) {
    latestReview.current = next;
    renderReview(next);
  }

  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await task();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function receive(data: TurnResult, returnTo?: Draft['returnTo'], showTranscript = true) {
    if (showTranscript && 'transcript' in data && data.transcript) {
      setTranscript(data.transcript);
      setEnglishText(data.englishText ?? '');
    }
    if (data.kind === 'stopped') setStopRequest(value => value + 1);

    if (data.kind === 'preview' || data.kind === 'clarification') {
      setReview({
        draft: {id: data.draftId, version: data.version, key: crypto.randomUUID(), kind: data.kind, returnTo},
        data,
        scroll: Boolean(returnTo)
      });
    } else if (data.kind === 'receipt' || data.kind === 'cancelled' || data.kind === 'reminder') {
      setReview(null);
      writePending(null);
    }

    const savedMessage = returnTo === 'account' ? 'Account added.' : returnTo === 'edit' ? 'Entry updated.' : 'Entry saved.';
    setStatus(data.kind === 'receipt' ? '' : data.say);
    if (data.kind === 'receipt') {
      setSaveNotice({message: savedMessage});
      setStopRequest(value => value + 1);
      setTranscript('');
      setEnglishText('');
    }
    if (data.kind === 'receipt' && data.person) {
      const id = data.person.id;
      await Promise.all([
        api.people().then(updated => ledger.setPeople(updated.people)).catch(error => {
          setStatus('Entry saved. Could not refresh accounts. ' + errorMessage(error));
        }),
        ledger.select(id)
      ]);
      if (returnTo) {
        navigate('accounts');
        ledger.setNotice({text: savedMessage, success: true});
      }
    }
    if (data.kind === 'cancelled' && returnTo) navigate('accounts');
    if (data.kind === 'reminder') {
      setReminder(data);
      if (data.nextPeople?.length) setReminderQueue(data.nextPeople);
    }
    if (data.kind === 'reminder' || data.kind === 'receipt') void ledger.reloadDashboard();
    if ('statement' in data && data.statement) {
      setReview(null);
      await ledger.select(data.statement.person.id);
    }
    if (returnTo !== 'account' && data.kind !== 'receipt') {
      const context = data.kind === 'clarification' ? [
        data.alias,
        data.amountPaise === undefined ? undefined : `${data.amountPaise / 100} rupaye`
      ].filter(Boolean) : [];
      await say([...context, data.say].join('. '));
    }
  }

  async function recover(pending: Draft) {
    setStatus('Checking whether this entry was saved…');
    try {
      const current = await api.draft(pending.id);
      if (current.receipt) await receive(current.receipt, pending.returnTo);
      else if (current.expired || current.state !== 'pending') {
        writePending(null);
        setReview(null);
        if (pending.returnTo === 'account') ledger.setNotice({text: 'This review expired. Open the account form again.', success: false});
        else setStatus('This draft closed. Start a new entry.');
      } else {
        navigate(pending.returnTo === 'account' ? 'accounts' : 'voice');
        setReview({draft: pending, data: null, scroll: true});
        setStatus('The entry is still pending.');
      }
    } catch (error) {
      const code = errorStatus(error);
      if (code === 404 || code === 401) writePending(null);
      const message = code ? 'Could not check this entry. ' + errorMessage(error) : 'Save status unknown. Refresh to check again.';
      if (pending.returnTo === 'account') ledger.setNotice({text: message, success: false});
      else setStatus(message);
    }
  }

  useEffect(() => {
    const pending = readPending();
    if (pending) void run(() => recover(pending));
    // Only recover on workspace mount. Each retry explicitly invokes recover.
  }, []);

  async function send(input: string | AudioClip, source: 'typed' | 'mic' | 'edit' = 'typed'): Promise<boolean> {
    if (lock.current) return false;
    if (source !== 'edit' && typeof input === 'string' && repeats.test(input.trim())) {
      await repeat();
      return false;
    }
    if (typeof input !== 'string' && !navigator.onLine) {
      setRetryClip(input);
      setStatus('Offline. This recording is unsaved.');
      return false;
    }

    let heard = false;
    const prior = latestReview.current?.draft;
    if (prior?.returnTo === 'account' && input !== 'radd karo') {
      navigate('accounts');
      ledger.setNotice({text: 'Finish reviewing this account first.', success: false});
      return false;
    }
    await run(async () => {
      const metadata = {clientTurnId: crypto.randomUUID(), draftId: prior?.id, version: prior?.version,
        key: prior?.key, personId: typeof input === 'string' && source === 'typed' ? ledger.selected ?? undefined : undefined};
      const mayConfirm = source !== 'edit' && (typeof input !== 'string' || confirms.test(input.trim()));
      if (prior?.kind === 'preview' && mayConfirm) writePending(prior);
      setStatus(typeof input === 'string' ? 'Checking entry…' : 'Reading your voice…');

      try {
        let payload: FormData | (typeof metadata & {text: string; replaceDraft?: true});
        if (typeof input === 'string') payload = {...metadata, text: input, replaceDraft: source === 'edit' || undefined};
        else {
          payload = new FormData();
          payload.set('audio', input.value, input.value.type.includes('mp4') ? 'turn.mp4' : 'turn.webm');
          payload.set('durationMs', String(input.durationMs));
          payload.set('language', language === 'mr' ? 'mr-IN' : 'hi-IN');
          for (const [key, value] of Object.entries(metadata)) {
            if (value !== undefined) payload.set(key, String(value));
          }
        }
        const data = await api.turn(payload);
        const text = 'transcript' in data ? data.transcript : undefined;
        heard = Boolean(text);
        writePending(null);
        if (source !== 'edit' && text && repeats.test(text)) await repeat();
        else await receive(data, prior?.returnTo);
      } catch (error) {
        const code = errorStatus(error);
        if (prior?.kind === 'preview' && mayConfirm && (!code || code === 503)) await recover(prior);
        else {
          writePending(null);
          if (prior?.returnTo === 'account') ledger.setNotice({text: errorMessage(error), success: false});
          else setStatus(errorMessage(error));
          if (code === 409 || code === 410) setReview(null);
        }
      }
    });
    return heard;
  }

  async function chooseReviewDetail(choice: {accountChoiceId: string} | {text: string}) {
    const review = latestReview.current;
    if (!review?.data) return;
    if ('accountChoiceId' in choice ? !review.data.needsAccount : !review.data.needsEntryKind) return;
    const {id, version, returnTo} = review.draft;
    await run(async () => {
      try {
        const data = await api.turn({...choice, clientTurnId: crypto.randomUUID(), draftId: id, version});
        if (data.kind === 'answer') setReview(null);
        await receive(data, returnTo, false);
      } catch (error) {
        if ([409, 410].includes(errorStatus(error) ?? 0)) setReview(null);
        setStatus(errorMessage(error));
      }
    });
  }

  async function manual(input: ManualInput) {
    if (review) {
      if (review.draft.returnTo === 'account') {
        navigate('accounts');
        ledger.setNotice({text: 'Finish reviewing this account first.', success: false});
      } else {
        navigate('voice');
        setStatus('Save or cancel the current draft first.');
      }
      setReview({...review, scroll: true});
      return;
    }
    await run(async () => {
      try {
        const preview = await api.preview(input);
        const source = 'name' in input ? 'account' : 'target' in input ? 'edit' : 'entry';
        if (source !== 'account') navigate('voice');
        else ledger.setNotice(null);
        await receive(preview, source);
      } catch (error) {
        ledger.setNotice({text: errorMessage(error), success: false});
      }
    });
  }

  async function confirm() {
    const review = latestReview.current;
    if (review?.draft.kind !== 'preview') return;
    const pending = review.draft;
    await run(async () => {
      writePending(pending);
      try {
        await receive(await api.confirm(pending), pending.returnTo);
      } catch (error) {
        const code = errorStatus(error);
        if (!code || code === 503) await recover(pending);
        else {
          writePending(null);
          setReview(null);
          if (pending.returnTo === 'account') ledger.setNotice({text: errorMessage(error), success: false});
          else setStatus(errorMessage(error));
        }
      }
    });
  }

  async function reviewReminder(id: string) {
    if (review?.draft.returnTo === 'account') {
      navigate('accounts');
      setReview({...review, scroll: true});
      ledger.setNotice({text: 'Finish reviewing this account first.', success: false});
      return;
    }
    navigate('voice');
    if (review) {
      setStatus('Finish the current entry first.');
      return;
    }
    await run(async () => {
      try { await receive(await api.reminder(id)); }
      catch (error) { setStatus(errorMessage(error)); }
    });
  }

  return {
    review, status, setStatus, transcript, englishText, busy, saveNotice, stopRequest, retryClip, reminder, reminderQueue,
    send, manual, confirm, reviewReminder,
    recheckTranscript: (text: string) => send(text, 'edit'),
    chooseAccount: (accountChoiceId: string) => chooseReviewDetail({accountChoiceId}),
    chooseEntryKind: (kind: Kind) => chooseReviewDetail({text: entryCommands[kind]}),
    isBusy: () => lock.current,
    cancel: () => {
      setRetryClip(null);
      return send('radd karo');
    },
    retryAudio: () => {
      if (!retryClip || !navigator.onLine || lock.current) return;
      setRetryClip(null);
      void send(retryClip);
    },
    closeReminder: () => setReminder(null),
    nextReminder: () => {
      const [id, ...rest] = reminderQueue;
      if (!id) return;
      setReminder(null);
      setReminderQueue(rest);
      void reviewReminder(id);
    }
  };
}

export type Transactions = ReturnType<typeof useTransactions>;
