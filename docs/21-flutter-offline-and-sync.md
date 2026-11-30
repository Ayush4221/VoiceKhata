# Flutter offline storage and sync

The app must stay usable in a shop with poor data without ever risking a wrong or duplicate ledger entry. The server remains the only source of truth for balances.

## What works offline

| Feature | Offline behaviour |
|---|---|
| Open app, see accounts, statements, dashboard | Yes, from the local cache, labelled **“As of <time>”** |
| Manual entry and new account | Queued in the outbox; labelled **“Not saved yet”** |
| Voice entry | No; needs the speech provider |
| Reminders | Message can be prepared and shared if the balance is cached; label the balance “as of” the sync time |
| Corrections | Queued like entries, only against entries the cache has seen |
| Export, delete account, change password | Online only |

## Local schema (drift)

| Table | Columns |
|---|---|
| `person` | `id`, `name`, `alias`, `phone`, `version`, `synced_at` |
| `entry` | `id`, `person_id`, `kind`, `amount_paise`, `date`, `target_id`, `receipt_id`, `note` |
| `balance` | `person_id`, `receivable_paise`, `payable_paise`, `as_of` (copied from server, never computed) |
| `dashboard_cache` | `json`, `as_of` |
| `outbox` | `local_id` (UUID), `kind` (`entry`, `correction`, `account`, `profile`), `payload` (JSON), `status`, `last_error`, `created_at`, `attempts` |
| `meta` | `key`, `value` (schema version, last full sync, server build) |

Local data is scoped by shop id in the database file name. Encrypt the database with SQLCipher and keep the key in secure storage when time allows; at minimum it is excluded from backups (`android:allowBackup="false"`).

## Read path

1. Show cached data immediately.
2. Refresh in the background with `GET /people`, `/people/:id/statement`, `/dashboard`.
3. Replace cached rows wholesale per account (never merge entries by hand).
4. A failed refresh keeps the cache and shows a banner; it never clears data.

## Write path (outbox)

1. Offline submit stores `{local_id, kind, payload}` with `status='queued'` and shows it in a **Waiting** list on Home and in the account detail.
2. On connectivity (listener plus periodic check and app resume), the sync service processes items **oldest first, one at a time**:
   - `POST /manual-preview` with the payload.
   - Success: mark `needs_review`, store the server preview (`draftId`, `version`, balance after).
   - Failure by validation or conflict: mark `blocked` with the message.
3. The owner opens **Review waiting entries**, sees each preview with the current balance, and taps Save. Confirm uses `Idempotency-Key = local_id`.
4. On receipt, delete the outbox item and refresh that account.
5. Drafts expire after 5 minutes, so previews are built when the owner opens the review screen, not in the background hours earlier. If a stored draft has expired, rebuild it.

Nothing is confirmed without a tap.

## Conflict rules

| Situation | Result |
|---|---|
| Account version changed on another device | Preview shows the new balance; owner reviews again |
| Amount now exceeds the balance | Blocked with the server message; owner edits or discards |
| Account deleted or nickname taken | Blocked; owner can rename and retry |
| Entry dated before yesterday | Blocked; owner picks today or yesterday |
| Same `local_id` sent twice | Server returns the stored receipt; one entry exists |
| App killed mid-sync | Outbox is durable; reopening resumes |

## Retry policy

Network errors: exponential backoff 5 s, 15 s, 60 s, 5 min, then wait for the next trigger. 4xx errors are not retried automatically. Cap `attempts` at 10, then ask the owner.

## Clock and dates

Business date is chosen on the device in Asia/Kolkata at the time of entry and validated by the server. If the device clock is more than 2 minutes from the server (`Date` header), warn the owner before queuing.

## Sign-out, lock and deletion

Sign-out warns if the outbox has items and wipes the database, tokens and caches on confirm. Account deletion wipes the same. App lock hides content; it does not delete the cache.

## Observability

Count `outbox_size`, `oldest_item_age`, `sync_success`, `sync_blocked_reason` as numbers only. Show the outbox size in Settings for support.

## Acceptance

| Case | Expected |
|---|---|
| Airplane mode, add two entries | Two Waiting items; accounts still readable |
| Reconnect and review both | Two entries, balances correct, outbox empty |
| Kill app during review save | No duplicate; retry returns the same receipt |
| Balance changes elsewhere | Review shows current balance; stale item blocked if invalid |
| Sign out with 1 waiting item | Warning; data wiped after confirmation |
| 5,000 cached entries | Account detail opens in under 300 ms on a mid-range phone |
