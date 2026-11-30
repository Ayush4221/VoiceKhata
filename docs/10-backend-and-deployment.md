# Backend hardening and deployment

## Gaps in the current server

| Gap | Risk | Fix |
|---|---|---|
| Rate limits keyed on `socket.remoteAddress` | Behind a proxy every user shares one limit | Read the client IP from `X-Forwarded-For` only when `TRUST_PROXY=1`, taking the entry added by the last trusted hop |
| Limits live in a process-local map | Lost on restart; not shared across instances | Keep for the single-instance release; document it. Move to a SQLite `rate_limit` table if scaling |
| Schema created inline with `CREATE TABLE IF NOT EXISTS` | No way to evolve safely | Add `schema_version` table and numbered migration files run by `npm run migrate` |
| Static files served with no cache or security headers | Weak defaults | Add headers below; hashed `/assets/*` get long cache, `index.html` gets `no-cache` |
| No structured logs | Cannot diagnose in production | One JSON line per request: `ts, route, status, ms, shop_hash, err_class` |
| No graceful shutdown | Torn writes on deploy | Handle `SIGTERM`: stop accepting, finish in-flight, close DB |
| Unbounded `turn` cache | Table grows | Cleanup deletes turns older than 24 h for demo shops and 7 days for owners |

## Mobile client support

The primary client is the Flutter app ([doc 13](13-flutter-app.md)). Add bearer-token auth with refresh rotation, an `X-App-Version` gate, device labels, and a published `docs/openapi.yaml`. Browser headers below still apply to any web build.

## Security headers

`Content-Security-Policy: default-src 'self'; connect-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: microphone=(self)`, and `Strict-Transport-Security` when `secure`.

## Configuration

| Variable | Purpose |
|---|---|
| `PORT`, `HOST` | Bind address. Use `0.0.0.0` in a container |
| `APP_ORIGIN` | Exact public origin; origin check compares against it |
| `COOKIE_SECURE` | Forced on when `APP_ORIGIN` is https |
| `SESSION_SECRET` | Required in production; the server refuses to start without it |
| `DB_PATH` | Path on the persistent volume |
| `TRUST_PROXY` | `1` when behind a reverse proxy |
| `SARVAM_API_KEY`, `DAILY_SPEECH_LIMIT` | Speech provider and daily cap |
| `ANTHROPIC_API_KEY`, `LLM_DAILY_LIMIT` | Parser fallback ([doc 14](14-llm-parser-fallback.md)) |
| `ENABLE_DEMO` | Offer isolated sample shops |

Add a startup check that prints missing production variables by name (never values) and exits non-zero.

## Endpoints to add

| Route | Purpose |
|---|---|
| `GET /health` | Ready only if the database is writable (exists today; keep it unauthenticated and payload-free) |
| `GET /api/v1/version` | Build ID and schema version for the evaluation sheet |
| `GET /api/v1/dashboard` | See [doc 12](12-dashboard-and-insights.md) |
| `POST /api/v1/people/:id/reminders` | See [doc 11](11-collections-and-reminders.md) |

## Deployment

1. **Host.** One small instance with a persistent volume and HTTPS (Fly.io, Railway or a VPS with Caddy). SQLite requires a single writer, so run one instance.
2. **Build.** `npm ci && npm run build`; container runs `npm run migrate && npm start`. Node 24.
3. **Volume.** Mount at `/data`, set `DB_PATH=/data/khata.sqlite`.
4. **Backups.** Run `npm run backup` daily via scheduler; keep 7 copies; verify one restore on a disposable copy before the event.
5. **Smoke test (clean phone with the release APK).** Register, add two accounts named Raju, record ₹50 by voice, reload, retry the confirm, correct the amount, sign out, open a private window and confirm an empty ledger.
6. **Rollback.** Keep the previous image. Because migrations are additive, redeploy it against the migrated database after a smoke test.

## Acceptance

- Restarting the container loses no confirmed entry.
- Two clients behind the proxy have separate rate-limit buckets.
- The server refuses to start in production without `SESSION_SECRET`.
- `/health` returns ready; stops returning ready when the volume is read-only.
