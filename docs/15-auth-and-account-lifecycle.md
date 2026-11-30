# Auth and account lifecycle

The release supports one owner per shop with email and password. Requirements below make it safe to hold real ledgers. Staff roles are a later item and are specified last.

## Existing behaviour to keep

scrypt password hashing, constant-time login comparison, hashed session tokens, HttpOnly SameSite=Strict cookies, 7-day sessions, origin check on writes, 15 auth attempts per 10 minutes per IP.

## Mobile sessions

The Flutter app uses bearer access tokens (15 min) with rotating refresh tokens (30 days, stored hashed, reuse revokes the family). Cookies remain for any web build. The session list shows both kinds with device labels. See [doc 13](13-flutter-app.md).

## Additions

| Feature | Behaviour |
|---|---|
| **Per-account lockout** | After 8 failed logins for one email in 15 minutes, delay further attempts for that email regardless of IP. Same generic error message |
| **Password reset** | `POST /auth/reset-request` always answers “If the email exists, we sent a link.” Token: 32 random bytes, stored as SHA-256 digest, single use, 30-minute expiry. `POST /auth/reset` sets a new password (12–200 chars) and revokes **all** sessions |
| **Email sending** | One provider adapter (SMTP or a transactional API) behind env vars. If unset, reset is disabled and the UI says so. Email body contains only the link |
| **Email verification** | Verification link on register; unverified shops work but show a banner and cannot use reset until verified |
| **Change password / email** | Requires the current password; revokes other sessions |
| **Session list** | `GET /sessions` returns device label, created, last seen; `DELETE /sessions/:id` and “sign out everywhere” |
| **Data export** | Full JSON and CSV of accounts, entries, reminders and phones, from `GET /export?format=json` |
| **Account deletion** | `POST /account/delete` requires password and typing the shop name. Deletes owner, shop, people, entries, drafts, receipts, reminders and sessions in one transaction. Backups age out under the retention window below |

## Retention

- Demo shops: 24 hours.
- Owner shops: kept until deleted by the owner; a shop with no sign-in for 12 months receives a notice by email and is deleted 30 days later unless the owner signs in.
- Database backups: 7 daily copies, deleted automatically; state this in the privacy text.
- Drafts: 5 minutes. Turn cache: 7 days. Auth reset tokens: on use or expiry.

## Schema changes

`owner.verified_at`, `owner.failed_count`, `owner.locked_until`, `login_session.label`, `login_session.last_seen`, `reset_token(digest, owner_email, expires, used_at)`. All additive.

## Staff roles (later)

Roles `owner` and `helper`. A helper signs in with their own credential, adds entries and reads statements, and cannot correct entries, change account details, export, delete, or see the dashboard’s trust score. Entries record `created_by`. Build only after the single-owner release passes field tests.

## Privacy text for the sign-up screen

State what is stored (shop name, email, accounts, entries, optional phone numbers), what leaves the device (short voice clips to the speech provider, unclear sentences to the language model), how to export and delete, and that the balances are the owner’s own record.

## Acceptance

| Case | Expected |
|---|---|
| Reset used twice | Second use fails |
| Reset completed | Every older session stops working immediately |
| Wrong password 8 times | Account delayed; correct password still delayed until the window ends |
| Delete account | All rows for the shop gone; login fails; export before deletion matches ledger |
| Registered email enumeration | Register, login and reset responses do not reveal whether an email exists (register keeps the existing explicit conflict message only if product accepts that trade-off; decide and document) |
