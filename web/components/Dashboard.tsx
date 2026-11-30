import { useState } from 'react';
import type { Balances } from '@/lib/api';
import type { Ledger } from '@/hooks/useLedger';
import { money } from '@/lib/ledger';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';
import { useLanguage } from './LanguageProvider';
import { Icon } from './Icon';
import { EntryLabel, LedgerFilters, matchesEntry, type EntryFilter } from './LedgerFilters';

export function BalanceTotals({receivablePaise, payablePaise}: Balances) {
  const {t} = useLanguage();
  return (
    <dl className="totals">
      <div><dt><Icon name="incoming" />{t('You will receive')}</dt><dd key={receivablePaise}>{money(receivablePaise)}</dd></div>
      <div><dt><Icon name="outgoing" />{t('You will pay')}</dt><dd key={payablePaise}>{money(payablePaise)}</dd></div>
    </dl>
  );
}

export function ShopBalances({ledger}: {ledger: Ledger}) {
  const {t} = useLanguage();
  const {stats, statsError, loadingStats} = ledger;
  return (
    <section className="shop-balances" aria-label={t('Open balances')} aria-live="polite" aria-busy={loadingStats}>
      {stats ? <BalanceTotals {...stats} /> : statsError ? (
        <div className="empty-ledger"><p>{statsError}</p><Button variant="outline" onClick={() => void ledger.reloadDashboard()}>{t('Try again')}</Button></div>
      ) : <div className="balance-skeleton" aria-label={t('Loading balances…')}><Skeleton className="h-12" /><Skeleton className="h-12" /></div>}
    </section>
  );
}

export function Dashboard({ledger, onRemind, onOpen, onEdit, busy}: {
  ledger: Ledger; onRemind: (id: string) => void; onOpen: (id: string) => void;
  onEdit: (personId: string, entryId: string) => void; busy: boolean;
}) {
  const {t} = useLanguage();
  const [filter, setFilter] = useState<EntryFilter>('all');
  const {stats, statsError, loadingStats} = ledger;
  const recent = stats?.recentEntries ?? [];
  const entries = recent.filter(entry => matchesEntry(filter, entry.kind));
  return (
    <section id="dashboard" className="voice" aria-labelledby="dashboard-title">
      <div className="ledger-heading">
        <h2 id="dashboard-title">{t('Recent entries')}</h2>
        {recent.length > 0 && <LedgerFilters value={filter} onChange={setFilter} />}
      </div>
      <div id="dashboard-content" aria-live="polite" aria-busy={loadingStats}>
        {statsError ? (
          <div className="empty-ledger"><p>{statsError}</p><Button variant="outline" onClick={() => void ledger.reloadDashboard()}>{t('Try again')}</Button></div>
        ) : stats ? (
          <>
            {entries.length > 0 ? (
              <table className="recent-entries" key={filter}>
                <thead><tr><th scope="col">{t('Account')}</th><th scope="col">{t('Entry type')}</th><th scope="col">{t('Amount')}</th></tr></thead>
                <tbody>{entries.map(entry => (
                  <tr key={entry.id}>
                    <td><Button variant="link" onClick={() => onOpen(entry.personId)}>{entry.alias}</Button>
                      <time dateTime={entry.date}>{entry.date}</time></td>
                    <td><EntryLabel kind={entry.kind} /></td>
                    <td><span>{money(entry.amount)}</span>
                      <Button type="button" variant="outline" size="sm" className="recent-edit" disabled={busy}
                        aria-label={t('Edit entry') + ': ' + entry.alias + ' ' + money(entry.amount)}
                        onClick={() => onEdit(entry.personId, entry.id)}>{t('Edit entry')}</Button>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            ) : <p className="empty-ledger">{t(recent.length ? 'No entries match this filter.' : 'No entries yet.')}</p>}
            <details className="follow-ups">
              <summary>{t('Who to follow up with')}</summary>
              <p>Today: sold {money(stats.todayPaise.sale)}, collected {money(stats.todayPaise.received)}, bought {money(stats.todayPaise.purchase)}, paid {money(stats.todayPaise.paid)}.</p>
              {stats.topDebtors.length ? (
                <ul className="entries">
                  {stats.topDebtors.map(account => (
                    <li key={account.personId}>
                      {account.alias} · {money(account.paise)} · {account.ageDays} days{' '}
                      <Button variant="outline" disabled={busy} onClick={() => onRemind(account.personId)}>{t('Remind')}</Button>
                    </li>
                  ))}
                </ul>
              ) : <p>{t('No open customer balances.')}</p>}
              <h3>{t('Age of open balances')}</h3>
              <p>{Object.entries(stats.aging).map(([days, value]) => days + ' days: ' + money(value)).join(' · ')}</p>
            </details>
          </>
        ) : (
          <>
            <p className="sr-only">{t('Loading balances…')}</p>
            <div className="balance-skeleton" aria-hidden="true"><Skeleton className="h-8" /><Skeleton className="h-8 w-4/5" /></div>
          </>
        )}
      </div>
    </section>
  );
}
