import { useEffect, useRef } from 'react';
import type { Transactions } from '@/hooks/useTransactions';
import type { Kind, Person } from '@/lib/api';
import { entryLabels, money } from '@/lib/ledger';
import { Icon } from './Icon';
import { useLanguage } from './LanguageProvider';
import { RegisterSelect } from './RegisterSelect';
import { Button } from './ui/button';
import { Card } from './ui/card';

export function ReviewCard({transactions, onRepeat, people}: {transactions: Transactions; onRepeat?: () => void; people?: Person[]}) {
  const {t} = useLanguage();
  const card = useRef<HTMLDivElement>(null);
  const {review, busy} = transactions;

  useEffect(() => {
    if (review?.scroll) card.current?.scrollIntoView({block: 'nearest'});
  }, [review]);

  if (!review) return null;
  const {data, draft} = review;
  const account = draft.returnTo === 'account';
  const alias = data?.alias ?? '';
  const amount = data?.amountPaise;
  const choices = data?.needsAccount ? people ?? [] : [];
  const details = [alias, amount === undefined ? '' : money(amount)].filter(Boolean).join(' · ');
  const title = details || (!data ? 'Confirm again' : draft.kind === 'preview' ? 'Review entry' : 'One more detail');

  return (
    <Card ref={card} id="review" className="gap-0 bg-[var(--voice-fill)] px-4 py-4 shadow-none motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-3 duration-300" aria-labelledby="review-title">
      <div className="review-heading"><Icon name="review" /><h3 id="review-title" tabIndex={-1}>{t(title)}</h3></div>
      {data?.entryKind && <p className="mb-1 text-sm font-medium">{t(entryLabels[data.entryKind])}</p>}
      <div id="readback">
        {data?.correction && amount !== undefined ? (
          <>
            <p>{t('Amount in rupees')} {money(data.correction.oldAmountPaise)} → {money(amount)}</p>
            <p>{t('Note')} {data.correction.oldNote || '—'} → {data.correction.newNote || '—'}</p>
          </>
        ) : account && data?.name ? <p>{t('Name')} · {data.name}</p> :
          t(data?.needsEntryKind ? 'Choose a transaction type' : data?.say ?? 'The entry is still pending. Retry the same save.')}
      </div>
      {choices.length > 0 && (
        <div className="mt-3 grid gap-2">
          <span id="voice-account-label" className="text-sm font-medium">{t('Choose an account')}</span>
          {choices.length <= 3 ? (
            <div className="flex flex-wrap gap-2" role="group" aria-labelledby="voice-account-label">
              {choices.map(person => (
                <Button key={person.id} type="button" variant="outline" disabled={busy}
                  onClick={() => void transactions.chooseAccount(person.id)}>{person.alias}</Button>
              ))}
            </div>
          ) : <RegisterSelect id="voice-account-picker" labelId="voice-account-label" value="" disabled={busy}
            placeholder={t('Choose an account')} options={choices.map(person => ({value: person.id, label: person.alias}))}
            onValueChange={id => void transactions.chooseAccount(id)} />}
        </div>
      )}
      {data?.needsEntryKind && (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-labelledby="readback">
          {(Object.keys(entryLabels) as Kind[]).map(kind => (
            <Button key={kind} type="button" variant="outline" disabled={busy}
              onClick={() => void transactions.chooseEntryKind(kind)}>{t(entryLabels[kind])}</Button>
          ))}
        </div>
      )}
      <div className="actions">
        <Button id="approve" hidden={draft.kind !== 'preview'} disabled={busy} className="motion-safe:active:scale-95"
          onClick={() => void transactions.confirm()}>{t(account ? 'Create account' : 'Save entry')}</Button>
        {onRepeat && <Button id="repeat" variant="outline" onClick={onRepeat}>{t('Repeat')}</Button>}
        <Button id="cancel" variant="ghost" disabled={busy} onClick={() => void transactions.cancel()}>{t('Cancel')}</Button>
      </div>
    </Card>
  );
}
