# Release verification

Recorded 28 November 2026 IST. Test shops were fictional.

| Check | Result |
|---|---|
| Submission startup | Ran `docker compose up` from the project root on Docker Engine 29.1.3 and Compose 2.40.3. The image built, migrations applied, and the homepage and health endpoint responded on port 4173. No project environment file or provider key was supplied. |
| Docker core flow | The [smoke script](../scripts/compose-smoke.mjs) exercised duplicate-name clarification, confirmed a ₹50 sale, accepted ₹20, and verified the ₹30 explanation, dashboard and untouched second account. Input was typed. |
| Docker persistence | A separate smoke run saved ₹39, restarted the Compose service, and read the same balance using the original sample-session cookie. |
| Backend | 46 test cases passed, including import validation and undo, tenant isolation, refresh-token reuse, stale reminders and a synthetic database backup/restore. |
| Android | Flutter analysis passed. The dev debug APK built and installed in the API 35 emulator. The integration test added two Rajus and proved that two queued entries stayed out of the ledger until reviewed and confirmed. |
| Android artifact | Standalone `app-dev-debug.apk`, version 1.0.0+1, SHA-256 `9896942678BE1175D6B93D7809C8710779A5C9C8ECDC80173851547F51CCD654`. This is the emulator/debug build. |

The local gate does not establish voice quality. Photo parsing and the language-model fallback were validated with synthetic data or test inputs. Live provider tests, the five-person results sheet, phone trials, production HTTPS and a distribution-signed APK still require a release environment. The Android client still uses secure storage for the outbox and cache, standard HTTP for the client, and partial English/Hindi copy. It has not been migrated to the full framework and localization stack in docs 18–19.
