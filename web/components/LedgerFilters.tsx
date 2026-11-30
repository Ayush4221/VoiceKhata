import type { Kind } from '@/lib/api';
import { entryLabels } from '@/lib/ledger';
import { useLanguage } from './LanguageProvider';
import { Button } from './ui/button';

const filters = {all: 'All', credit: 'Credit', payment: 'Payments'} as const;
export type EntryFilter = keyof typeof filters;

function group(kind: Kind) {
  return kind === 'sale' || kind === 'purchase' ? 'credit' : 'payment';
}

export function matchesEntry(filter: EntryFilter, kind: Kind) {
  return filter === 'all' || group(kind) === filter;
}

export function EntryLabel({kind}: {kind: Kind}) {
  const {t} = useLanguage();
  return <span className="entry-kind" data-kind={group(kind)}>{t(entryLabels[kind])}</span>;
}

export function LedgerFilters({value, onChange}: {value: EntryFilter; onChange: (filter: EntryFilter) => void}) {
  const {t} = useLanguage();
  return (
    <div className="ledger-filters" role="group" aria-label={t('Filter ledger')}>
      {(Object.keys(filters) as EntryFilter[]).map(item => (
        <Button type="button" key={item} variant="outline" className="rounded-full" aria-pressed={item === value} onClick={() => onChange(item)}>
          {t(filters[item])}
        </Button>
      ))}
    </div>
  );
}
