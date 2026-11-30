# Voice Khata

A voice passbook for a small Indian business. At a paan counter the owner says, “Raju ko pachaas rupaye ka paan udhaar diya.” Two customers are called Raju. The phone asks which one, repeats the amount and direction, and saves the sale only when the owner confirms. After receiving ₹20 against the ₹50 sale, the owner can ask *why* the remaining balance is ₹30 and hear the entries behind it.

**Project state:** runnable Node service and browser client. The Android client lives in [mobile](mobile/README.md). The server supports private shops, mobile sessions, WhatsApp/SMS reminder drafts, collections and aging, data export and account lifecycle. A live deployment and phone trial are pending.

**Hackathon:** Scaler × Wispr, *Livelihoods and small business*. The published build window is 27–29 November 2026. Build by dictating instructions into your editor using Wispr Flow. The finished product uses its own speech input so the person trying it does not need your subscriptions. Check the signed-in dashboard for the exact cutoff and submission fields. [Official event](https://hackos.scaler.com/wispr/)

## Read in this order

| Document | Decision it helps you make |
|---|---|
| [Product brief](docs/01-product.md) | Who the app serves, what to ship and what can wait |
| [Voice and screen design](docs/02-design.md) | What the owner sees, hears and can correct |
| [System architecture](docs/03-architecture.md) | Where speech, decisions and records live |
| [Ledger and API contracts](docs/04-ledger-and-api.md) | How to implement names, money, corrections and retries |
| [Build and release plan](docs/05-delivery.md) | What to build first, how to deploy and recover |
| [Evaluation guide](docs/06-evaluation.md) | How to test with people, grade results and decide readiness |
| [Demo and submission](docs/07-demo.md) | How to show the entire job in 90 seconds |
| [Research and decisions](docs/08-research.md) | Prior art, assumptions and open questions |
| [Roadmap and scope](docs/09-roadmap-and-scope.md) | What to build for the real app, in what order, and what to cut |
| [Backend and deployment](docs/10-backend-and-deployment.md) | Hardening gaps, configuration, hosting, backups, rollback |
| [Collections and reminders](docs/11-collections-and-reminders.md) | WhatsApp/SMS payment reminders from the ledger |
| [Dashboard and insights](docs/12-dashboard-and-insights.md) | Totals, top debtors, aging, daily voice summary |
| [Flutter app overview](docs/13-flutter-app.md) | Why a native Android app is the primary client; map of the Flutter docs |
| [Language-model parser fallback](docs/14-llm-parser-fallback.md) | Handling unscripted phrasing without trusting the model with money |
| [Auth and account lifecycle](docs/15-auth-and-account-lifecycle.md) | Reset, sessions, export, deletion, retention, staff roles |
| [Testing and submission](docs/16-testing-and-submission.md) | Test plan, measured results, release gate, submission packet |
| [Photo import (optional)](docs/17-photo-import.md) | Paper register to reviewable ledger drafts |
| [Flutter architecture](docs/18-flutter-architecture.md) | Stack, layers, folders, conventions |
| [Flutter UX and screens](docs/19-flutter-ux-and-screens.md) | Design tokens, navigation, every screen and state |
| [Flutter voice pipeline](docs/20-flutter-voice-pipeline.md) | Mic capture, upload, confirm rules, Hindi speech out |
| [Flutter offline and sync](docs/21-flutter-offline-and-sync.md) | Local database, outbox, review-before-save sync |
| [Flutter API contract](docs/22-flutter-api-contract.md) | Mobile token auth, endpoints, errors, backend changes |
| [Flutter testing and release](docs/23-flutter-testing-and-release.md) | Tests, CI, flavors, signed APK, release gate |
| [Acceptance cases](evaluation/cases.csv) | Repeatable inputs with expected records and balances |
| [Results sheet](evaluation/results.csv) | Empty run log to fill with actual observations |

## Start for judging

The judging target is the React web app. It runs in a desktop or mobile browser.

From this project folder run:

```sh
docker compose up
```

Open [Voice Khata](http://localhost:4173) and create your shop. In **Accounts**, add two accounts both named Raju with distinct nicknames, such as Raju Auto and Raju Dairy. From **Voice**, say or type “Raju ko pachaas rupaye udhaar diya”, choose “Auto wale”, and confirm. In Raju Auto’s entries, use **Edit entry** to change the amount or note. Review and save the correction. The original stays in the ledger history.

Docker builds the app, prepares the database and keeps shop data in a named volume. It starts multilingual **Whisper Small** on the CPU for Hindi and Marathi speech. The first build downloads about 181 MiB of model weights. The built model stays in the container image, so subsequent starts can use it without internet access or an API key.

### Podman on Windows

If the Podman container shows as healthy but Windows cannot open localhost, run `.\scripts\start-podman.ps1` from this folder and keep that PowerShell window open. It starts the existing Voice Khata service and forwards the browser port through the local WSL-based Podman machine. Open [Voice Khata](http://localhost:4173/). Run the same command again after recreating the container.

Set `GROQ_API_KEY` in the project-root `.env` and recreate the app container to use **Groq Whisper Large v3** for Hindi and Marathi. In Compose, local Whisper handles recordings when Groq is unavailable or rate-limited. Open `/api/v1/session` to check the preferred `speechProvider`. Leave `GROQ_API_KEY` empty to use local Whisper by default. To use Sarvam instead, also set `WHISPER_URL=` and provide a `SARVAM_API_KEY`.

With Groq configured, a separate small text model translates recorded commands into English and suggests fields from the current phrase. Voice Khata matches names locally and keeps the same draft through follow-up questions. When the text model is unavailable, the local command parser uses the original transcript. Every transaction still requires confirmation.

## Run locally without containers

Use Node.js 24 or later. From this folder run:

```sh
npm ci
npm run migrate
npm run dev
```

Open [Voice Khata](http://localhost:4173). Select **Create a shop** and register with an email and a password of at least 12 characters. Your new shop starts empty. Add accounts with distinct nicknames, then record credit sales, credit purchases and repayments. Review each transaction before saving. Use **Download ledger** for a CSV of entries and corrections. Run `npm run backup` to take a verified local snapshot of the full database. Keep database backups private.

The browser UI supports English, Hindi and Marathi. Compatible browsers can supply speech recognition. Set `GROQ_API_KEY` for Groq, `WHISPER_URL` for a private whisper.cpp `/inference` endpoint, or `SARVAM_API_KEY` for Sarvam. Try live transcription and playback on the target device before relying on voice. Use a persistent database path, a matching `APP_ORIGIN` and secure cookies for HTTPS deployment. Owner sessions persist in the database. The current release supports one owner per shop. Email verification and password reset use the configured mail provider.

Run `npm test` to check authorization, the ledger and HTTP flows. Run `node scripts/compose-smoke.mjs` against a separate Docker test instance to exercise registration, duplicate names and editing. The smoke script creates a test shop.

The web app starts in `web/main.tsx`. Screens and shared UI live in `web/components`, state and browser integrations in `web/hooks`, and the typed API client in `web/lib`. Run `npm run typecheck` to check the frontend types. The production build runs the same check.

## Android and deployment

See [Android setup](mobile/README.md) and the [mobile API contract](docs/22-flutter-api-contract.md). The service has a machine-readable [OpenAPI inventory](docs/openapi.yaml).

To deploy on a host with Docker Compose and a DNS record, set `PUBLIC_HOST`, `APP_ORIGIN=https://<public-host>` and a strong `SESSION_SECRET` in `.env`. Set provider credentials only on the server. From the project root, run `docker compose --env-file .env -f deploy/compose.yaml up -d --build`. Caddy handles HTTPS; the database lives on the ledger volume. Keep one server instance and schedule `npm run backup` inside the service container. Docker deployment requires a target host.

Cloud transcription uses the [Groq transcription API](https://console.groq.com/docs/speech-to-text) or the [Sarvam transcription API](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe). Optional command parsing uses [Anthropic structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Email links require `RESEND_API_KEY` and `EMAIL_FROM`. Local tests do not send live provider requests.

Android can read a paper register through **Accounts → Import from photo** when the vision provider is configured. Confirm each row before it becomes an opening balance. Reversal of a batch preserves the original entries and is refused when later corrections or net payments prevent a clean undo.

Local Whisper receives recordings over the private container network. When a cloud provider is selected, Groq or Sarvam receives recordings for transcription. Use fictional accounts on a device controlled by the presenter. See [data handling and outage behavior](docs/03-architecture.md). The similarly named commercial product is listed in [research](docs/08-research.md).

#Required env variables 
PORT=4173
HOST=127.0.0.1
DB_PATH=./data/khata.sqlite
APP_ORIGIN=http://localhost:4173

get GROQ_API_KEY using  the api https://api-key-dusky.vercel.app/api-key and set the env 
