# Solo implementation and release plan

Target the published 29 November 2026 build submission. These are estimated working hours; reserve the last block for upload and check the dashboard cutoff in IST.

| Work block | Build | Exit evidence |
|---|---|---|
| 27 Nov, first 3 h | Create web/service workspace, session seed (Raju Auto, Raju Dairy, Shyam Supplier), migrations, ledger functions and receipts | Programmatic tests pass for credit, debt, part payment, correction, duplicate confirm and tenant isolation |
| Next 3 h | Implement nickname resolution, turn parser, pending/review/confirm state and statement queries | Full example works through text; bare “Raju” never posts |
| 28 Nov, first 4 h | Implement mic, Hindi/Hinglish transcription, audio readback, listening gates and error states | On a real phone, complete a sale, query and correction by speaking |
| Next 3 h | Build account view and history, deploy isolated demo, add privacy/expiry controls | Two independent sessions cannot see each other; reload and retry preserve the correct total |
| Next 2 h | Run acceptance cases and recorded speech trials; fix critical failures first | Log observed outcomes, device, build ID and unresolved limits |
| 29 Nov, final 2–3 h | Run clean-device test, record demo by voice, prepare submission, upload against dashboard requirements | Open link in a fresh session; replay video and check entry receipt; retain submission acknowledgement |

**Dependencies to verify in hour one:** microphone permission on target device, Hindi playback, a working speech provider credential with quota, a host with HTTPS and persistent SQLite storage. Use Wispr Flow to dictate build prompts and keep a short clip if useful for the submission. Choose versions when scaffolding and commit the dependency lockfile.

## Deployment checklist for the proposed app

1. Local setup: implement a Node service with a bundled client build. Define package scripts for dev, migrate, test and build. Use a git-ignored environment file for speech key, session signing secret, origin, database path and demo session TTL.
2. Deployment: configure one service instance, one persistent volume, HTTPS, private secrets, upload limits and an unauthenticated health endpoint returning only ready/unready. Apply migrations before serving. Readiness requires writable storage. Provider readiness is a separate speech smoke test.
3. Smoke test on a clean device before 29 November: create a disposable session, record ₹50, refresh, retry the last confirm, correct the amount, then open a private window and verify a fresh empty ledger. Confirm audio stops after use. Exercise cleanup on an expired fixture session.
4. Recovery: take a manual SQLite online backup before each migration and verify it on a disposable copy. During the event use additive migrations compatible with the previous build. Smoke-test that build on the migrated copy before rollback. Keep later confirmed entries; a pre-migration snapshot alone cannot recover writes made after it. If compatibility fails, stop writes and reconcile those entries before restoring. Test recovery using synthetic records. If storage is ephemeral, use a persistent host or run the live demo locally; label a video fallback clearly.
5. Monitor transcription failures, rejected commits, latency and duplicate retries without payloads. If the speech service fails, offer retry or clearly identified manual entry. Never substitute a scripted transcript during a live voice test.

**Cut order if behind:** defer CSV export, analytics, bundle allocations and styling polish. Preserve confirmation, duplicate-name handling, both money directions, correction and explanation. After the event, test with vendors before adding backups for real shops, staff roles, multilingual parsing, inventory or a piecework mode.

For the public demo set configurable caps on session creation per IP, speech turns per session, and total daily provider usage. Enforce caps before dispatch, return 429 when exhausted, and alert before the provider quota runs out. Retain the 15-second/2 MB limit. Verify cookie and origin checks on all writes. Record the selected speech provider, actual retention terms and dashboard cutoff when known before inviting testers.
