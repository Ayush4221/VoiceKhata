import type { Kind } from './api';

export const entryLabels: Record<Kind, string> = {
  sale: 'Credit sale',
  received: 'Payment received',
  purchase: 'Credit purchase',
  paid: 'Payment sent'
};

export function entryKind(value: FormDataEntryValue | null): Kind {
  if (value === 'sale' || value === 'received' || value === 'purchase' || value === 'paid') return value;
  throw new Error('Choose an entry type.');
}

const rupees = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 2});
export const money = (paise: number) => '₹' + rupees.format(paise / 100);
export const formText = (data: FormData, key: string) => String(data.get(key) ?? '');
