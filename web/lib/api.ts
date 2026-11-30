export type Kind = 'sale' | 'purchase' | 'received' | 'paid';

export interface Person {
  id: string;
  name: string;
  alias: string;
  phone?: string | null;
  version: number;
}

export interface Entry {
  id: string;
  kind: Kind;
  amount: number;
  date: string;
  target: string | null;
  note: string | null;
}

export interface Balances {
  receivablePaise: number;
  payablePaise: number;
}

export interface Statement extends Balances {
  person: Person;
  history: Entry[];
}

export interface DashboardData extends Balances {
  todayPaise: Record<Kind, number>;
  topDebtors: {personId: string; alias: string; paise: number; ageDays: number}[];
  aging: Record<string, number>;
  accountBalances: Record<string, Balances>;
  recentEntries: (Pick<Entry, 'id' | 'kind' | 'amount' | 'date'> & {personId: string; alias: string})[];
}

export type SpeechProvider = 'groq' | 'whisper' | 'sarvam';

export interface Session {
  title: string | null;
  people: Person[];
  speech: boolean;
  speechProvider?: SpeechProvider | null;
  recovery?: boolean;
  verified?: boolean;
}

export type Shop = Session & {title: string};

export interface ReviewData {
  kind: 'preview' | 'clarification';
  draftId: string;
  version: number;
  name?: string;
  alias?: string;
  needsAccount?: boolean;
  needsEntryKind?: boolean;
  amountPaise?: number;
  entryKind?: Kind;
  correction?: {oldAmountPaise: number; oldNote: string | null; newNote: string};
  say: string;
  transcript?: string;
}

export interface Reminder {
  kind: 'reminder';
  say: string;
  text: string;
  phone?: string | null;
  nextPeople?: string[];
}

export type TurnResult = (ReviewData | Reminder |
  {kind: 'receipt'; say: string; person?: Person; entry?: Entry | null; transcript?: string} |
  {kind: 'answer' | 'cancelled' | 'stopped'; say: string; transcript?: string; statement?: Statement}) & {englishText?: string};

export type ManualInput =
  | {name: string; alias: string}
  | {person: string; amount: string; note: string; kind: Kind}
  | {person: string; amount: string; note: string; target: string};

export interface Draft {
  id: string;
  version: number;
  key: string;
  kind: ReviewData['kind'];
  returnTo?: 'account' | 'entry' | 'edit';
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';
export const errorStatus = (error: unknown) => error instanceof ApiError ? error.status : undefined;

async function request<T>(path: string, body?: object, headers?: Record<string, string>): Promise<T> {
  const form = body instanceof FormData;
  const response = await fetch('/api/v1' + path, body === undefined ? undefined : {
    method: 'POST',
    headers: {...(form ? {} : {'Content-Type': 'application/json'}), ...headers},
    body: form ? body : JSON.stringify(body)
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null) as {message?: string} | null;
    throw new ApiError(failure?.message ?? 'This request could not be completed.', response.status);
  }
  return response.json() as Promise<T>;
}

const accountPath = (id: string) => '/people/' + encodeURIComponent(id);
const draftPath = (id: string) => '/drafts/' + encodeURIComponent(id);
type Message = {message: string};
type People = {people: Person[]};

export const api = {
  session: () => request<Session>('/session'),
  signIn: (body: {email: string; password: string}) => request<Shop>('/login', body),
  register: (body: {email: string; password: string; title: string}) => request<Shop>('/register', body),
  logout: () => request<{signedOut: boolean}>('/logout', {}),
  requestReset: (email: string) => request<Message>('/auth/reset-request', {email}),
  reset: (token: string, password: string) => request<Message>('/auth/reset', {token, password}),
  verify: (token: string) => request<Message>('/auth/verify', {token}),
  people: () => request<People>('/people'),
  dashboard: () => request<DashboardData>('/dashboard'),
  statement: (id: string) => request<Statement>(accountPath(id) + '/statement'),
  profile: (id: string, body: {name: string; alias: string; phone: string; version: number}) =>
    request<People>(accountPath(id) + '/profile', body),
  preview: (input: ManualInput) => request<ReviewData>('/manual-preview', input),
  reminder: (id: string) => request<TurnResult>(accountPath(id) + '/reminders', {}),
  turn: (body: FormData | {clientTurnId: string; text: string; personId?: string; draftId?: string; version?: number; key?: string; replaceDraft?: true} |
    {clientTurnId: string; accountChoiceId: string; draftId: string; version: number}) =>
    request<TurnResult>('/turns', body),
  draft: (id: string) => request<{receipt?: TurnResult; expired: boolean; state: string}>(draftPath(id)),
  confirm: (draft: Draft) => request<TurnResult>(draftPath(draft.id) + '/confirm',
    {version: draft.version}, {'Idempotency-Key': draft.key})
};
