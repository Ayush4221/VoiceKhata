# Testing, measured results and submission

Extends [doc 06](06-evaluation.md) and [doc 07](07-demo.md) for the added features. The result sheet is the evidence judges will look for; fill it with real runs.

## Automated tests (`npm test` for the backend, `flutter test` for the app)

Target at least 40 tests, all runnable without network or API keys (provider calls are stubbed).

| Area | Tests |
|---|---|
| Parser | Every row of `evaluation/cases.csv` as an executable case; Devanagari digits; number words; bare “Raju” never posts; excess payment refused |
| Ledger | Money bounds; reversal arithmetic; both-sided balances; idempotent confirm; stale account version |
| Auth | Register, login, lockout, reset single use, session revoke, deletion removes every row |
| Isolation | Shop A cannot read or write shop B drafts, statements, reminders, dashboard, export |
| Dashboard | Property test: totals equal brute-force recomputation; aging allocation sums to receivable |
| Reminders | Zero balance, no phone, two Rajus, stale balance, duplicate confirm |
| LLM fallback | Stubbed model returning bad ids and absent amounts is ignored; injection text has no effect |
| Mobile auth | Bearer login, refresh rotation, reuse revokes family, cookie path unchanged |
| App | Widget tests for entry, voice sheet states, outbox replay; integration test of the demo script against a local server |
| HTTP | Origin check, size limits, 429 limits, headers present, `/health` read-only behaviour |
| Migrations | Apply on a copy of the previous schema; run twice safely |

App-side tests, CI and the APK release gate live in [doc 23](23-flutter-testing-and-release.md).

## Manual and device checks

1. Clean Android phone: install the signed release APK, grant mic, speak the 90-second script ([doc 07](07-demo.md)).
2. Second Android phone (different maker): confirm the Hindi voice, mic quality and app lock.
3. Noisy environment: run five scripted turns with background noise; log failures.
4. Offline: queue two entries, reconnect, review, save ([doc 13](13-flutter-app.md)).
5. Reminder: link opens WhatsApp with the right text and number ([doc 11](11-collections-and-reminders.md)).

## Measured results to report

Run at least 5 people (friends, family or a shopkeeper) through the script on a real phone. Log each in `evaluation/results.csv`.

| Metric | Source | Target |
|---|---|---|
| Task completion without help | `pass_fail`, `help_needed` | 80% or better |
| Wrong-person saves | `unexpected_writes` | 0 |
| Reversed directions saved | readback review | 0 |
| Median turn latency | `latency_ms` | Under 3 s with speech, under 1 s typed |
| Clarification count for the two-Raju case | `clarifications` | 1 |
| Rule-only vs rule+model pass rate on L01–L30 | cases | Report both |

Report the numbers as observed, with sample size, device and network. State limits plainly (small sample, fictional data, one language).

## Release gate (before submitting)

- [ ] Public HTTPS URL opens in a fresh private window and shows sign-in
- [ ] Full demo script passes on the deployed build with the real speech provider
- [ ] `npm test` green; build ID recorded on the sheet
- [ ] Daily backup runs and one restore tested
- [ ] Secrets absent from the repo; `.env` ignored
- [ ] Privacy text matches the actual providers
- [ ] Results sheet has real rows

## Submission packet

| Item | Content |
|---|---|
| Title and theme | Voice Khata, Livelihoods and small business |
| Problem and user | Small-shop owner who loses track of udhaar and has to chase it; paan-shop example |
| Demo | Signed APK download link plus a test login or sample shop; backend URL; fallback recording labelled as such. Flutter web link if built |
| Video (90 s) | Two Rajus → confirm → part-payment → correction → “why” → reminder link opens WhatsApp → dashboard |
| Source | Git repository with README and these docs |
| Evidence | Results sheet summary, test count, build ID, build-by-voice clip if requested |
| Limits | Online speech, single owner, one main language, AI service used for unclear sentences |

Use the dashboard’s submission form as the source of truth for fields and the cutoff time in IST.

## Version control

Initialise git before building further. Commit per feature, tag the build submitted, and put the tag in the results sheet. `data/`, `.env`, `dist/` and `node_modules/` stay ignored.
