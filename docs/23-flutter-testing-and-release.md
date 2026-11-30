# Flutter testing, build and release

Covers the app only. Backend tests and the submission packet are in [doc 16](16-testing-and-submission.md).

## Test pyramid

| Level | Tools | What it covers | Run |
|---|---|---|---|
| Unit | `flutter_test`, `mocktail` | Money formatting, Indian number grouping, amount input validation, API error mapping, token refresh single-flight, outbox state machine, date handling in Asia/Kolkata | Every commit |
| Widget | `flutter_test`, golden files for key screens | Loading, empty, error and content states; preview card; voice sheet states; Hindi and English at 1× and 2× text scale | Every commit |
| Repository | In-memory drift, fake API server (`shelf` or `http_mock_adapter`) | Cache replace, outbox replay, idempotent retry returns one entry | Every commit |
| Integration | `integration_test` on an emulator or phone against a local backend with `DB_PATH=:memory:` | The 90-second script by typed commands; sign in and out; offline queue; correction; reminder link | Before each build for judges |
| Voice (manual) | Real phone and Sarvam key | Mic permission, noise, Hindi readback | Before release |
| Accessibility | `flutter test` semantics checks, TalkBack pass | Labels, focus order, large text | Before release |
| Performance | `flutter run --profile`, DevTools | Cold start, scroll 1,000 entries, memory | Before release |

## Key cases (must exist as tests)

1. A bare “Raju” never produces a Save button until a person is chosen (voice or chip).
2. Save sends one confirm with a stable idempotency key; double tap sends one.
3. Network failure on confirm triggers a draft check before any retry; the UI shows the receipt if the first attempt succeeded.
4. Expired access token: one refresh, original request replays once; a reused refresh token signs out.
5. Offline: two queued entries produce two review items; confirming both gives exactly two entries.
6. Balances on screen equal the server values; changing a cached entry locally never alters a displayed balance.
7. Sign out wipes the database, secure storage and preferences that hold shop data.
8. App lock: after 60 s in the background the lock screen appears and recents show a privacy cover.
9. Amount input rejects `0`, `100000`, three decimals, and negative or non-numeric text; accepts `50`, `50.5`, `99999.99`.
10. App version below `minApp` shows the update screen and blocks actions.

## CI

A GitHub Actions workflow (or equivalent) with these jobs:

1. `flutter pub get`, `dart format --set-exit-if-changed`, `flutter analyze`.
2. `flutter test --coverage`; fail below 70% on `core/` and `data/`.
3. Build `flutter build apk --debug` to prove the project compiles.
4. Start the backend (`node server/index.ts` with in-memory DB) and run `integration_test` on an emulator for tagged smoke tests.

Secrets (keystore, API keys) come from CI secrets, never the repository.

## Build configurations

| Flavor | Backend | Notes |
|---|---|---|
| `dev` | `http://10.0.2.2:4173` (emulator) or LAN IP | Cleartext allowed, debug tools on |
| `staging` | Deployed test backend | HTTPS, sample shop button on |
| `prod` | Production backend | HTTPS only, obfuscated, sample shop optional |

Commands:

```
flutter build apk --release --flavor prod --dart-define-from-file=config/prod.json --obfuscate --split-debug-info=build/symbols
flutter build appbundle --release --flavor prod --dart-define-from-file=config/prod.json
```

Use `--split-per-abi` for sideloaded APKs to keep them small (target under 25 MB).

## Android configuration checklist

- `applicationId` `in.voicekhata.app`; `minSdk 24`; `targetSdk` current stable.
- Permissions: `INTERNET`, `RECORD_AUDIO` only. Add `<queries>` for `https`, `sms`, `whatsapp` intents so link launching works on Android 11+.
- `android:allowBackup="false"`, `android:usesCleartextTraffic="false"` in release.
- `FLAG_SECURE` set when app lock or privacy mode is on.
- Launcher icon, adaptive icon and splash in brand colours; app name “Voice Khata”.
- ProGuard/R8 enabled; keep rules for the plugins used.
- Signing: create an upload keystore once, store it and its passwords outside the repository and back them up; reference through `key.properties` ignored by git.

## Release process

1. Bump `version:` in `pubspec.yaml` (for example `1.0.0+3`).
2. Tag the repository `app-v1.0.0+3`.
3. Run unit, widget, repository and integration tests; run the manual checklist.
4. Build the signed release APK; record SHA-256 of the file.
5. Install on a clean phone with no developer tools; run the 90-second script against the production backend.
6. Publish: GitHub release or a download link for the APK; Play internal testing track if time allows.
7. Record version, build number, tag, APK hash and device models on the results sheet.

## Crash and error reporting

Optional Sentry or Firebase Crashlytics with these rules: no request bodies, names, amounts, phone numbers or transcripts; scrub breadcrumbs; user id is a hash of the shop id; off by default in dev, on in prod with a visible privacy note.

## Device matrix for the demo

| Device | Purpose |
|---|---|
| Mid-range Android 12+ phone | Primary demo and voice trials |
| Older or low-RAM Android 10 phone | Performance and Hindi voice availability |
| Emulator with Hindi locale | Layout and string length checks |

## Release gate (app)

- [ ] `flutter analyze` and all tests green; coverage threshold met
- [ ] Signed release APK installs and runs on two phones
- [ ] Voice script passes with the real provider on both phones
- [ ] Offline queue test passes in airplane mode
- [ ] Hindi strings reviewed; large-text layout checked
- [ ] No secrets, keystore or `.env` in the repository
- [ ] Build number, tag and APK hash recorded
