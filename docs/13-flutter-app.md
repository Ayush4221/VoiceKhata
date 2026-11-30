# Flutter mobile app (primary client): overview

**Decision.** The product is a native Flutter app, Android first. It replaces the React page as the main client. The Node service stays as the backend. A Flutter web build from the same code is a later, optional target; the React page stays only until that exists. This supersedes the earlier PWA plan.

Toolchain on the build machine: Flutter with Dart 3.13, JDK 17 and the Android SDK are installed. iOS needs a Mac and is out of scope for the hackathon.

## Why native helps this product

| Need | Native gain |
|---|---|
| Voice | Reliable mic, recording and an on-device Hindi voice; no browser permission quirks |
| Reminders | Direct share intents to WhatsApp and SMS; contact picker for phone numbers |
| Offline | Local database, a durable queue, background sync |
| Trust | App lock with fingerprint or PIN on a shared shop phone |
| Reach | Installs from an APK or Play listing; home-screen icon; notifications |

## Flutter document set

| Doc | Contents |
|---|---|
| [18 Architecture](18-flutter-architecture.md) | Stack, layering, folder layout, environments, conventions |
| [19 UX and screens](19-flutter-ux-and-screens.md) | Design principles, tokens, navigation, every screen and state, accessibility |
| [20 Voice pipeline](20-flutter-voice-pipeline.md) | Capture, upload, confirm rules, text to speech, failure handling |
| [21 Offline and sync](21-flutter-offline-and-sync.md) | Local schema, outbox, review-before-save sync, conflicts |
| [22 API contract](22-flutter-api-contract.md) | Headers, mobile token auth, endpoints, error codes, backend work needed |
| [23 Testing and release](23-flutter-testing-and-release.md) | Test pyramid, CI, flavors, signing, APK release gate |

Backend-side features the app depends on: [reminders](11-collections-and-reminders.md), [dashboard](12-dashboard-and-insights.md), [language-model fallback](14-llm-parser-fallback.md), [auth lifecycle](15-auth-and-account-lifecycle.md), [deployment](10-backend-and-deployment.md).

## Order of work

1. Project setup, theme, API client, login with token refresh ([18](18-flutter-architecture.md), [22](22-flutter-api-contract.md)).
2. Accounts, statement, manual entry with preview and confirm ([19](19-flutter-ux-and-screens.md)).
3. Voice sheet with record, upload, readback and confirm ([20](20-flutter-voice-pipeline.md)).
4. Dashboard and reminders.
5. Offline outbox and cached reads ([21](21-flutter-offline-and-sync.md)).
6. App lock, settings, export, delete account.
7. Tests, signed APK, two-phone run ([23](23-flutter-testing-and-release.md)).

## Acceptance (summary)

| Case | Expected |
|---|---|
| Fresh install on Android 11+ | Sign in, create shop, empty accounts, no crash |
| Voice script from [doc 07](07-demo.md) | Same outcomes as the server tests; each readback spoken in Hindi |
| Airplane mode, queue two entries, reconnect | Two previews wait for review; saving creates exactly two entries |
| Token expiry during use | Silent refresh; no sign-out, no duplicate entry |
| App lock after 61 s in background | Prompt shown; ledger hidden in recents |
| Release APK | Installs on a clean phone; `flutter analyze` clean |
