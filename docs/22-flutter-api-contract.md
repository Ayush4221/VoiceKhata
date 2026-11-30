# Flutter API contract and mobile authentication

The Flutter app talks to the existing Node service under `/api/v1`. Ledger and draft rules remain in [doc 04](04-ledger-and-api.md). This document lists what the app calls, plus the mobile auth additions the backend must provide.

## Common headers

| Header | Value |
|---|---|
| `Authorization` | `Bearer <accessToken>` on every authenticated call |
| `X-Client` | `mobile` (changes login/register response to tokens and skips cookies) |
| `X-App-Version` | `1.0.0+12` |
| `X-Device` | Device label, for the session list |
| `Idempotency-Key` | On every confirm; stable across retries |
| `Content-Type` | `application/json` or `multipart/form-data` for audio |

Bearer requests skip the browser origin check. Cookie requests keep it.

## Authentication

| Route | Request | Response |
|---|---|---|
| `POST /auth/register` | `{title,email,password}` | `201 {accessToken, refreshToken, expiresIn, title, people, speech}` |
| `POST /auth/login` | `{email,password}` | `200` same shape |
| `POST /auth/refresh` | `{refreshToken}` | `200 {accessToken, refreshToken, expiresIn}`; the old refresh token is consumed |
| `POST /auth/logout` | `{refreshToken}` | `200`; revokes the token family and current access token |
| `GET /session` | — | `{title, demo, people, speech, demoAvailable}` |
| `POST /demo-sessions` | — | Sample shop tokens if enabled |

Existing `/register` and `/login` cookie routes stay for any web client.

**Token model.** Access token: 32 random bytes, 15 minutes, stored server-side as a SHA-256 digest. Refresh token: 32 random bytes, 30 days, hashed, linked to a family id. Each refresh consumes the token and issues a new pair in the same family. Presenting an already-used refresh token revokes the whole family and returns `401 {code:"refresh_reuse"}`. Password change and reset revoke all families.

**Client behaviour.** The dio interceptor attaches the access token, and on `401 {code:"token_expired"}` calls refresh once (single-flight, requests queue behind it) and replays the request with the same idempotency key. A second 401 signs out. Tokens live in secure storage only.

## Endpoints used by the app

| Area | Calls |
|---|---|
| People | `GET /people`, `POST /manual-preview` with `{name,alias}`, `POST /people/:id/profile` `{name,alias,version,phone}` |
| Statement | `GET /people/:id/statement` → `{person, history, entries, receivablePaise, payablePaise}` |
| Entry | `POST /manual-preview` `{person,kind,amount,note}`; correction adds `target` |
| Voice turn | `POST /turns` (JSON text or multipart audio) |
| Draft | `GET /drafts/:id`, `POST /drafts/:id/confirm`, `POST /drafts/:id/cancel` |
| Dashboard | `GET /dashboard` ([doc 12](12-dashboard-and-insights.md)) |
| Reminders | `POST /people/:id/reminders` ([doc 11](11-collections-and-reminders.md)) |
| Account | `GET /sessions`, `DELETE /sessions/:id`, `GET /export?format=json`, `POST /account/delete` ([doc 15](15-auth-and-account-lifecycle.md)) |
| Meta | `GET /version` → `{build, schema, minApp}` |

## Errors

Body: `{message, code?}`. Codes the app must handle:

| Status | `code` | App action |
|---|---|---|
| 401 | `token_expired` | Refresh once |
| 401 | `refresh_reuse`, `invalid` | Sign out |
| 403 | — | Show message; do not retry |
| 404 | — | Item gone; refresh list |
| 409 | `stale`, `exists` | Show message; review latest data |
| 410 | — | Draft expired; start again |
| 422 | — | Show field message |
| 426 | `app_too_old` | Block with “Update the app” |
| 429 | — | Respect `Retry-After`; offer manual entry for voice |
| 503 | — | Treat as unknown outcome; check `GET /drafts/:id` before retrying a confirm |

## Models

Amounts are integer paise named `*Paise`; dates are `YYYY-MM-DD` in Asia/Kolkata; ids are UUID strings. Dart models are generated from `docs/openapi.yaml` (to be written with the backend change) with `freezed` and `json_serializable`. Unknown fields are ignored; unknown `kind` values render as a generic entry.

## Compatibility

Only additive changes within `/api/v1`. The server returns `minApp`; the app compares it with its version on start and on a 426. Breaking changes need `/api/v2` and a store release first.

## Security rules

HTTPS only in `staging` and `prod`; reject cleartext in release (`usesCleartextTraffic=false`). No tokens or amounts in URLs or logs. Pin the host name in config, not the certificate, for the hackathon; certificate pinning is optional later.

## Backend work this contract needs

Bearer verification beside cookies, refresh-token table with families, `X-Client` handling on login, `/auth/*` aliases, `GET /version`, `GET /dashboard`, reminders, session list, JSON export, OpenAPI file, 426 gate, `Retry-After` on 429. Tests are listed in [doc 16](16-testing-and-submission.md).
