import type { Draft } from './api';

const pendingKey = 'khata-pending-confirm';

export function readPending(): Draft | null {
  try {
    const value = sessionStorage.getItem(pendingKey);
    if (!value) return null;
    const draft = JSON.parse(value) as Partial<Draft> | null;
    if (!draft || typeof draft.id !== 'string' || typeof draft.version !== 'number' ||
        typeof draft.key !== 'string' || (draft.kind !== 'preview' && draft.kind !== 'clarification')) return null;
    return draft as Draft;
  } catch {
    return null;
  }
}

export function writePending(draft: Draft | null) {
  try {
    if (draft) sessionStorage.setItem(pendingKey, JSON.stringify(draft));
    else sessionStorage.removeItem(pendingKey);
  } catch {}
}
