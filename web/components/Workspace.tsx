import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLedger } from '@/hooks/useLedger';
import { useReadback } from '@/hooks/useReadback';
import { useTransactions } from '@/hooks/useTransactions';
import { useVoiceCapture } from '@/hooks/useVoiceCapture';
import { errorMessage, type Shop } from '@/lib/api';
import { pages, type Page } from '@/navigation';
import { AccountsPanel } from './AccountsPanel';
import { Dashboard, ShopBalances } from './Dashboard';
import { Icon } from './Icon';
import { useLanguage } from './LanguageProvider';
import { ReviewCard } from './ReviewCard';
import { VoicePanel } from './VoicePanel';
import { Button } from './ui/button';

function Settings({signOut}: {signOut: () => Promise<void>}) {
  const {t} = useLanguage();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    setStatus('');
    try { await signOut(); }
    catch (error) { setStatus(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return (
    <section className="settings voice" aria-labelledby="settings-title">
      <h2 id="settings-title">{t('Shop settings')}</h2>
      <Button id="logout" variant="outline" disabled={busy} onClick={() => void logout()}>{t('Sign out')}</Button>
      <p id="settings-status" role="status">{t(status)}</p>
    </section>
  );
}

export function Workspace({shop, page, navigate, initialStatus, signOut}: {
  shop: Shop;
  page: Page;
  navigate: (page: Page) => void;
  initialStatus?: string;
  signOut: () => Promise<void>;
}) {
  const {language, t} = useLanguage();
  const [quiet, setQuiet] = useState(false);
  const [editEntry, setEditEntry] = useState<{personId: string; entryId: string} | null>(null);
  const ledger = useLedger(shop.people);
  const readback = useReadback(language, quiet);
  const transactions = useTransactions({ledger, language, navigate, say: readback.say, repeat: readback.repeat});
  const reviewingAccount = transactions.review?.draft.returnTo === 'account';
  const capture = useVoiceCapture({
    serverSpeech: shop.speech,
    enabled: page !== 'settings' && !reviewingAccount,
    language,
    willPause: () => transactions.isBusy() || readback.isPlaying(),
    onText: text => transactions.send(text, 'mic'),
    onAudio: transactions.send,
    onStatus: transactions.setStatus
  });
  const grid = useRef<HTMLDivElement>(null);
  const previousPage = useRef(page);
  const {stop} = capture;

  useEffect(() => {
    if (transactions.stopRequest) stop();
  }, [transactions.stopRequest, stop]);

  useLayoutEffect(() => {
    const changed = previousPage.current !== page;
    previousPage.current = page;
    if (!changed || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = grid.current?.animate(
      [{opacity: .6, transform: 'translateY(5px)'}, {opacity: 1, transform: 'none'}],
      {duration: 180, easing: 'ease-out'}
    );
    return () => animation?.cancel();
  }, [page]);

  return (
    <div id="workspace" data-page={page}>
      <div className="title">
        <h1 id="workspace-title">{page === 'home' ? shop.title : t(pages[page])}</h1>
        {page === 'home' && <p id="workspace-caption">{t('Record shop credit and payments as they happen.')}</p>}
        {page === 'accounts' && <p id="workspace-caption">{t('Pick an account to see its balance and history.')}</p>}
      </div>
      {(page === 'home' || page === 'accounts') && <ShopBalances ledger={ledger} />}
      <div role="status" aria-live="polite" aria-atomic="true">
        {transactions.saveNotice && <div id="save-toast" className="save-toast">
          <Icon name="check" />{t(transactions.saveNotice.message)}
        </div>}
      </div>
      <div className="workspace-grid" ref={grid}>
        <AccountsPanel ledger={ledger} onPreview={input => {
          if ('name' in input) stop();
          void transactions.manual(input);
        }} accountReview={reviewingAccount && <ReviewCard transactions={transactions} />}
          reviewOpen={Boolean(transactions.review)} busy={transactions.busy}
          editEntry={page === 'accounts' ? editEntry : null} onEditOpened={() => setEditEntry(null)} />
        <VoicePanel capture={capture} transactions={transactions} quiet={quiet} onQuiet={setQuiet} speechProvider={shop.speechProvider} people={ledger.people}
          onRepeat={() => void readback.repeat()} initialStatus={initialStatus} />
        <Dashboard ledger={ledger} onRemind={id => void transactions.reviewReminder(id)} busy={transactions.busy}
          onOpen={id => { setEditEntry(null); void ledger.select(id); navigate('accounts'); }}
          onEdit={(personId, entryId) => {
            setEditEntry({personId, entryId});
            void ledger.select(personId);
            navigate('accounts');
          }} />
        <Settings signOut={async () => { stop(); readback.stop(); await signOut(); }} />
      </div>
    </div>
  );
}
