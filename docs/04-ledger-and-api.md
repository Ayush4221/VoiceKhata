# Ledger specification and service contract

## Data model

| Record | Required fields and constraints |
|---|---|
| Shop | UUID, currency INR, time zone Asia/Kolkata, session ownership, expiry |
| Person | UUID, shop ID, display name, spoken nickname, normalized nickname, version; unique normalized nickname per shop. Names may repeat. |
| Draft | UUID, shop and session, person ID if resolved, intent, amount in paise, business date, version, expected person version, status, expiry. A correction also has target entry ID. |
| Entry | UUID, shop, person, type, positive integer paise, business date, created-at UTC, confirmation ID, optional reversal target. Ledger rows are immutable. |
| Confirmation | Shop, request key, draft ID/version, payload fingerprint, stored receipt. Unique request key per shop and at most one successful commit per draft. |

Index entries by (shop, person, business date, created-at). Composite foreign keys or equivalent checks prevent cross-shop references. Derive balances from entries for the prototype. Name normalization trims spaces and folds case. Resolve an exact unique nickname first; romanization and fuzzy matches may suggest candidates but require user selection. Check collisions for both new and renamed nicknames.

## Money rules

Keep **two balances** for each person. Positive receivable means they owe the owner; positive payable means the owner owes them. Never net them silently.

| Spoken event | Canonical type | Receivable delta | Payable delta |
|---|---|---:|---:|
| Sold goods on credit | CREDIT_SALE | +amount | 0 |
| Received payment from person | PAYMENT_IN | −amount | 0 |
| Bought goods on credit | CREDIT_PURCHASE | 0 | +amount |
| Paid person back | PAYMENT_OUT | 0 | −amount |

Parse money as decimal text into integer paise. Reject excess precision, zero, negative, unclear units and numbers above the per-entry limit. For the demo, an overpayment is left unposted. Ask for the actual amount applied to outstanding credit. Customer advances need an explicit future model.

**Fixture:** With Raju Auto at ₹0, sale ₹50 → receivable ₹50; payment ₹30 → ₹20. Correct *payment* to ₹20 → ₹30. A separate ₹80 purchase from the same person leaves ₹30 to receive **and** ₹80 to pay. Raju Dairy remains at zero throughout. The explanation cites active entries in date order and labels edits with old and new amounts.

**Corrections:** resolve one target by account, date and event type; if two match, ask. In one database transaction append a reversal of the active entry and a replacement with its new amount. Reverse using the exact opposite deltas of the target type. A unique reversal-target constraint prevents double reversals. Recalculate the affected side before committing; reject edits that would make it negative. Keep original date for the replacement, new timestamp for the change. Prototype supports amount corrections; a wrong account in a draft is editable before posting. Moving a posted entry across accounts is a later feature.

## API surface

All routes below are under /api/v1. Use JSON except audio upload. Endpoints and examples are a proposed implementation contract.

| Route | Input | Success |
|---|---|---|
| POST /demo-sessions | Empty | 201, isolated shop and session cookie |
| POST /turns | Multipart audio (max 15 s / 2 MB) or JSON text; clientTurnId, optional draftId/version | Tagged result: clarification, preview, answer, cancelled or receipt |
| POST /drafts/{id}/confirm | Version and Idempotency-Key header | 201 receipt on first commit; identical retry returns saved receipt |
| POST /drafts/{id}/cancel | Current version | Marks pending draft cancelled |
| GET /people/{id}/statement | Optional date filter within session’s shop | Entries plus whole-account balances; separately label period totals |
| GET /drafts/{id} | Authenticated session | Draft status and receipt ID if committed |

Example preview after nickname resolution:

```json
{"kind":"preview","draftId":"d1","version":2,"person":{"id":"p1","alias":"Raju Auto"},"type":"CREDIT_SALE","amountPaise":5000,"balanceAfter":{"receivablePaise":5000,"payablePaise":0},"say":"Raju Auto ko pachaas rupaye udhaar diye. Save karun?"}
```

A spoken yes maps to the same confirm handler as the button. Bind it to the current session, active draft and version; require an explicit affirmative, not a substring in a longer sentence. A new person requires a preview of their name and nickname. Persist the person and optional first entry together on final approval. De-duplicate turn IDs separately from confirms. Expire idle drafts after five minutes.

**Commit order:** authorize → look up existing request key and compare fingerprint → obtain write transaction → recheck request key, draft state/version and account version → validate proposed balances → insert all rows, increment account version, save receipt, commit → acknowledge. Same key with a different payload returns 409. Stale version returns 409 with a new review requirement. An expired draft returns 410. Invalid amount returns 422; restricted access returns 401 or 404. On provider timeout return 503 with retry guidance and no write.

## Representation and boundary rules

Use a nullable reversal target as the row discriminator. An ordinary entry has no target and contributes the delta in the table. A reversal copies its target’s shop, person, business date, type and positive amount; it contributes the **negative** of that delta. Reject a reversal of a reversal or of an already reversed row. A replacement is an ordinary row in the same correction confirmation. Sum **all signed rows** for balances. For an explanation, list ordinary entries with no reversal against them. For audit history, group the original, reversal and replacement using target and confirmation IDs. Never filter the original out and also count its reversal in the same balance calculation.

At first preview the server resolves today/yesterday against the shop date in Asia/Kolkata and freezes that business date through confirmation. Read it back explicitly across midnight. Parse Hindi/English number words, including sau and hazaar, only where the parser has an exact mapping. Read rupees and paise separately; for an unknown form such as an unsupported fractional multiplier, ask for digits or whole rupees plus paise. Enforce the product limit on the server.

Only a live, complete, reviewed draft in the current session can be confirmed. The client generates one random request key per review version and keeps it with the pending confirmation. Both tap and speech reuse it. Bind the fingerprint to operation, draft ID and version. Retain committed request keys until shop deletion. A duplicate received with a fresh key for an already committed draft cannot create a second receipt. Use SQLite’s write transaction before the final rechecks; a busy timeout leaves the client free to retry the same key.
