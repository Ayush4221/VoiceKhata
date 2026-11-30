# Roadmap and scope for the real app

Docs 01–08 describe the shop-ledger prototype. Docs 09–17 and the Flutter set 18–23 describe what turns it into a deployable app and a strong hackathon entry. Build in this order; each row names its spec and the evidence that it is done.

| Order | Work | Spec | Done when |
|---|---|---|---|
| 1 | Backend hardening and deployment | [10](10-backend-and-deployment.md) | Public HTTPS URL; restart keeps data; per-user rate limits hold behind the proxy |
| 2 | Collections and WhatsApp reminders | [11](11-collections-and-reminders.md) | Owner says “Raju Auto ko yaad dilao” and a prefilled WhatsApp message opens after confirm |
| 3 | Dashboard and insights | [12](12-dashboard-and-insights.md) | Home screen shows totals, top debtors and aging that match the ledger exactly |
| 4 | Flutter Android app (primary client) with offline queue | [13](13-flutter-app.md), [18](18-flutter-architecture.md)–[23](23-flutter-testing-and-release.md) | Signed APK installs on a phone; voice script passes; offline entries post once after review |
| 5 | Language-model parser fallback | [14](14-llm-parser-fallback.md) | Unscripted phrasing reaches a correct preview; the model never posts or computes money |
| 6 | Auth and account lifecycle | [15](15-auth-and-account-lifecycle.md) | Password reset, session list, data export and account deletion work |
| 7 | Tests, measured results, submission | [16](16-testing-and-submission.md) | Results sheet filled; clean-device run passed; video recorded |
| Optional | Photo of paper register to ledger | [17](17-photo-import.md) | Photo yields reviewable drafts; nothing saves without confirm |

**Client decision:** the Flutter app is the product and the priority. The Node service is the backend; the React page stays only until a Flutter web build can replace it. Work 1 and 2 now serve the app: add mobile token auth ([doc 13](13-flutter-app.md)) during hardening.

## Non-negotiable rules (apply to every feature)

1. **Money stays exact.** Integer paise, server-side arithmetic, same limits as [doc 04](04-ledger-and-api.md). No feature may compute a balance outside the ledger service.
2. **Nothing saves without confirm.** Every new write path produces a draft, a readback and a confirmed version, or an explicit tap. Reminders send nothing by themselves.
3. **Tenant isolation.** Every new table carries `shop` and uses composite keys. New endpoints reuse the existing session check.
4. **No payload logging.** Logs hold event name, duration and error class only: no names, amounts, transcripts, phone numbers or images.
5. **Additive migrations.** Each release applies on top of the previous build’s schema so rollback ([doc 05](05-delivery.md)) stays possible.

## Cut order if time runs out

Drop photo import, then trust score, then the offline queue (keep online-only entry), then Flutter web, then LLM fallback. Never drop hardening, deployment, reminders or the measured results. A deployed app with a clear reminder flow and real numbers beats a wider feature list.

## Time budget (about 20 hours)

Hardening and deploy 3 h · reminders 3 h · dashboard 3 h · Flutter app 12 h (this is now the largest block; cut earlier items first) · LLM fallback 4 h · auth lifecycle 4 h. Reserve the last block for tests, results and video ([doc 16](16-testing-and-submission.md)).
