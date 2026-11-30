import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Ledger } from '@/hooks/useLedger';
import { api, errorMessage, type Entry, type ManualInput, type Person, type Statement } from '@/lib/api';
import { entryKind, entryLabels, formText, money } from '@/lib/ledger';
import { BalanceTotals } from './Dashboard';
import { Icon } from './Icon';
import { EntryLabel, LedgerFilters, matchesEntry, type EntryFilter } from './LedgerFilters';
import { useLanguage } from './LanguageProvider';
import { RegisterSelect } from './RegisterSelect';
import { Button } from './ui/button';
import { Input } from './ui/input';

type OnPreview = (input: ManualInput) => void;

function ProfileForm({person, reviewOpen, onUpdate}: {
  person: Person; reviewOpen: boolean; onUpdate: (people: Person[]) => Promise<void>;
}) {
  const {t} = useLanguage();
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const fields = [['name', 'Name', 60], ['alias', 'Nickname', 80], ['phone', 'Phone (optional, +91)', 13]] as const;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (reviewOpen) {
      setStatus('Save or cancel the current entry first.');
      return;
    }
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      const result = await api.profile(person.id, {name: formText(form, 'name'), alias: formText(form, 'alias'),
        phone: formText(form, 'phone'), version: person.version});
      await onUpdate(result.people);
    } catch (error) {
      setStatus(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <details>
      <summary>{t('Edit account details')}</summary>
      <form className="manual-form" onSubmit={submit}>
        {fields.map(([key, label, max]) => (
          <label key={key}><span>{t(label)}</span><Input name={key} defaultValue={person[key] ?? ''}
            required={key !== 'phone'} type={key === 'phone' ? 'tel' : 'text'} maxLength={max} /></label>
        ))}
        <Button variant="outline" disabled={saving}>{t('Save account details')}</Button>
        <p role="status">{t(status)}</p>
      </form>
    </details>
  );
}

function EntryRow({entry, personId, historyLabel, onPreview, busy, openEditor, onEditOpened}: {
  entry: Entry; personId: string; historyLabel: string; onPreview: OnPreview; busy: boolean;
  openEditor: boolean; onEditOpened: () => void;
}) {
  const {t} = useLanguage();
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const amount = useRef<HTMLInputElement>(null);
  const formId = 'edit-' + entry.id;

  useEffect(() => {
    if (openEditor && !historyLabel) {
      setEditing(true);
      onEditOpened();
    }
  }, [openEditor, historyLabel, onEditOpened]);

  useEffect(() => {
    if (editing) {
      amount.current?.focus();
      amount.current?.select();
    }
  }, [editing]);

  return (
    <li>
      <div className="entry-line">
        <div>
          <div className="entry-value"><EntryLabel kind={entry.kind} /><strong>{money(entry.amount)}</strong></div>
          <small><time dateTime={entry.date}>{entry.date}</time>{entry.note ? ' · ' + entry.note : ''} · {entry.id.slice(0, 6)}</small>
          {historyLabel && <small>{t(historyLabel)}</small>}
        </div>
        {!historyLabel && <Button ref={editButton} type="button" variant="outline" aria-controls={formId}
          aria-expanded={editing} disabled={busy} onClick={() => setEditing(value => !value)}>{t('Edit entry')}</Button>}
      </div>
      {!historyLabel && (
        <form className="entry-edit" id={formId} hidden={!editing} onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          onPreview({person: personId, target: entry.id, amount: formText(data, 'amount'), note: formText(data, 'note')});
        }}>
          <label><span>{t('Amount in rupees')}</span><Input ref={amount} name="amount" inputMode="decimal" required defaultValue={(entry.amount / 100).toFixed(2)} /></label>
          <label><span>{t('Note')}</span><Input name="note" maxLength={120} defaultValue={entry.note ?? ''} /></label>
          <div className="actions">
            <Button variant="outline" disabled={busy}>{t('Review correction')}</Button>
            <Button type="button" variant="outline" onClick={() => { setEditing(false); editButton.current?.focus(); }}>{t('Cancel')}</Button>
          </div>
        </form>
      )}
    </li>
  );
}

function StatementView({statement, ledger, onPreview, reviewOpen, busy, editId, onEditOpened}: {
  statement: Statement; ledger: Ledger; onPreview: OnPreview; reviewOpen: boolean; busy: boolean;
  editId?: string; onEditOpened: () => void;
}) {
  const {t} = useLanguage();
  const [filter, setFilter] = useState<EntryFilter>('all');
  const reversed = new Set(statement.history.map(entry => entry.target));
  const activeFilter = editId ? 'all' : filter;
  const entries = statement.history.filter(entry => matchesEntry(activeFilter, entry.kind)).reverse();
  return (
    <>
      <h3>{statement.person.alias}</h3>
      <BalanceTotals {...statement} />
      <ProfileForm person={statement.person} reviewOpen={reviewOpen} onUpdate={async people => {
        ledger.setPeople(people);
        await ledger.select(statement.person.id);
      }} />
      {statement.history.length > 0 && <LedgerFilters value={activeFilter} onChange={setFilter} />}
      {entries.length ? (
        <ul className="entries statement-entries">
          {entries.map(entry => (
            <EntryRow key={entry.id} entry={entry} personId={statement.person.id} onPreview={onPreview} busy={busy}
              openEditor={editId === entry.id} onEditOpened={() => { setFilter('all'); onEditOpened(); }}
              historyLabel={entry.target ? 'Reversal' : reversed.has(entry.id) ? 'Corrected original' : ''} />
          ))}
        </ul>
      ) : <p className="empty-ledger">{t(statement.history.length ? 'No entries match this filter.' : 'No entries yet.')}</p>}
    </>
  );
}

function NewEntryForm({personId, onPreview, busy, onError}: {
  personId: string; onPreview: OnPreview; busy: boolean; onError: (message: string) => void;
}) {
  const {t} = useLanguage();
  return (
    <details id="manual-entry-panel">
      <summary>{t('Enter a transaction')}</summary>
      <form id="manual-entry" className="manual-form" onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
          onPreview({person: personId, kind: entryKind(form.get('kind')),
            amount: formText(form, 'amount'), note: formText(form, 'note')});
        } catch (error) { onError(errorMessage(error)); }
      }}>
        <div className="form-field">
          <span id="entry-type-label">{t('Entry type')}</span>
          <RegisterSelect id="entry-type" labelId="entry-type-label" name="kind" defaultValue="sale"
            options={Object.entries(entryLabels).map(([value, label]) => ({value, label: t(label)}))} />
        </div>
        <label><span>{t('Amount in rupees')}</span><Input name="amount" inputMode="decimal" required /></label>
        <label><span>{t('Note')}</span><Input name="note" maxLength={120} /></label>
        <Button variant="secondary" disabled={busy}>{t('Review entry')}</Button>
      </form>
    </details>
  );
}

export function AccountsPanel({ledger, onPreview, reviewOpen, busy, editEntry, onEditOpened, accountReview}: {
  ledger: Ledger; onPreview: OnPreview; reviewOpen: boolean; busy: boolean;
  editEntry: {personId: string; entryId: string} | null; onEditOpened: () => void;
  accountReview?: ReactNode;
}) {
  const {t} = useLanguage();
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const people = ledger.people.filter(person => [person.name, person.alias].some(value => value.toLowerCase().includes(term)));
  const {account, notice, selected} = ledger;
  const personForm = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (notice?.success && notice.text === 'Account added.') {
      personForm.current?.reset();
      setSearch('');
    }
  }, [notice]);

  return (
    <section className="accounts" aria-labelledby="people-label">
      <div className="voice-head">
        <h2 id="people-label">{t('Account list')}</h2>
        <Button asChild variant="outline" className="min-h-11 text-foreground no-underline">
          <a href="/api/v1/export" download>{t('Download ledger')}</a>
        </Button>
      </div>
      <p id="account-status" role="status">{notice && !notice.success ? t(notice.text) : ''}</p>
      <div className="account-workbench">
        <div className="account-directory">
          <details>
            <summary>{t('Add an account')}</summary>
            <form id="manual-person" ref={personForm} className="manual-form" onSubmit={event => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              onPreview({name: formText(form, 'name'), alias: formText(form, 'alias')});
            }}>
              <label><span>{t('Name')}</span><Input name="name" required maxLength={60} /></label>
              <label><span>{t('Nickname')}</span><Input name="alias" required maxLength={80} /></label>
              <Button variant="secondary" disabled={busy || Boolean(accountReview)}>{t('Review account')}</Button>
            </form>
          </details>
          {accountReview}
          <label htmlFor="account-search">{t('Find an account')}</label>
          <div className="account-search"><Icon name="search" />
            <Input id="account-search" className="ps-8" type="search" value={search} placeholder={t('Name or nickname')} onChange={event => setSearch(event.currentTarget.value)} />
          </div>
          <nav id="people" aria-label={t('People')}>
            {people.length ? people.map(person => {
              const balance = ledger.stats?.accountBalances?.[person.id];
              return (
              <button key={person.id} type="button" className="account-row" aria-pressed={person.id === selected}
                onClick={() => { onEditOpened(); void ledger.select(person.id); }}>
                <span className="account-initial" aria-hidden="true">{person.alias.trim().split(/\s+/).slice(0, 2)
                  .map(word => Array.from(word)[0]).join('').toUpperCase()}</span>
                <span><strong>{person.alias}</strong>{person.name !== person.alias && <small>{person.name}</small>}</span>
                {balance && <span className="account-due">
                  {balance.receivablePaise > 0 && <small>{t('Due in')} {money(balance.receivablePaise)}</small>}
                  {balance.payablePaise > 0 && <small>{t('Due out')} {money(balance.payablePaise)}</small>}
                </span>}
              </button>
              );
            }) : <p className="empty-ledger">{t(ledger.people.length ? 'No accounts match.' : 'No accounts yet.')}</p>}
          </nav>
        </div>
        <div className="account-ledger">
          {account.kind === 'loaded' && <NewEntryForm key={account.statement.person.id} personId={account.statement.person.id}
            onPreview={onPreview} busy={busy} onError={text => ledger.setNotice({text, success: false})} />}
          <div id="statement" aria-live="polite">
            {account.kind === 'loaded' ? <StatementView key={account.statement.person.id + ':' + account.statement.person.version}
              statement={account.statement} ledger={ledger} onPreview={onPreview} reviewOpen={reviewOpen} busy={busy}
              editId={editEntry?.personId === account.statement.person.id ? editEntry.entryId : undefined}
              onEditOpened={onEditOpened} /> :
              <p>{t(account.kind === 'loading' ? 'Opening account…' : account.kind === 'error' ? account.message : 'Select an account to see its entries.')}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
