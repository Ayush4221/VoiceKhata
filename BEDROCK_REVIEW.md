# Amazon Bedrock Project Review

- **Project:** `Voice-Khata`
- **Reviewed at (UTC):** 2026-11-27 07:18:14
- **Region:** `ap-south-1`
- **Model:** `global.anthropic.claude-opus-5-5`
- **Files included:** 9
- **Analysis chunks submitted:** 9
- **Files/entries skipped:** 3

> **Review limitations:** This is an AI-assisted, read-only review of selected text files. The tool does not execute the project, run tests, inspect binary files, or independently verify dependency vulnerabilities. Validate findings before acting on them.

## Project structure

```text
Voice-Khata/
  README.md
  docs/01-product.md
  docs/02-design.md
  docs/03-architecture.md
  docs/04-ledger-and-api.md
  docs/05-delivery.md
  docs/06-evaluation.md
  docs/07-demo.md
  docs/08-research.md
```

## Consolidation failed

Bedrock could not create the consolidated report: `Read timeout on endpoint URL: "https://bedrock-runtime.ap-south-1.amazonaws.com/model/global.anthropic.claude-opus-5-5/converse"`

The per-file analysis notes are included below so the review is not lost.

---

## Appendix: Per-file analysis notes

### File: `README.md` (part 1/1)

# README.md Review: Voice-Khata

## 1. Role of this file

`README.md` is the entry point and index for a **planning-only repository**.

- **L3** describes the product: a voice-driven credit ledger ("khata") for small Indian shops. It disambiguates customers with the same name, confirms the amount and direction before saving, and can explain how a balance was reached.
- **L5** states plainly that there is no application, no measured accuracy, no user interviews and no deployment.
- **L11–22** link eight design documents and two CSV files.
- **L24** defines the first milestone and the finish line.

**Bottom line:** the file is honest about its scope, which is its main strength. Its main weakness, for a hackathon entry, is that it describes intent and contains no implementation.

## 2. Dependencies, interfaces and data flow

The README does not name any technology stack, speech engine, storage, language support or deployment target. It defers all of these to other files:

| Topic | Deferred to |
|---|---|
| Architecture | `docs/03-architecture.md` |
| Ledger and API contracts | `docs/04-ledger-and-api.md` |
| Deployment | `docs/05-delivery.md` |

The intended flow can be inferred from **L3** and **L24**:

1. Speech (or plain text) goes into one shared parser.
2. The parser disambiguates the customer, then reads back the amount and direction.
3. The owner confirms explicitly.
4. The entry is saved to the ledger.
5. Balance explanations are built from the stored entries.

**L24** sensibly sends text and voice through the same parser. This lets the logic be tested without speech recognition noise.

## 3. Confirmed weaknesses

These are confirmed at the documentation level. There is no code to contain defects.

| # | Severity | Category | Location | Evidence | Impact | Recommendation |
|---|---|---|---|---|---|---|
| 1 | High (hackathon readiness) | Completeness | L5 | "No application… or deployment is claimed." | Nothing can be demoed or judged on function. The 90-second demo (`docs/07-demo.md`) cannot run. | Prioritise the L24 milestone. Update L5 when code exists. |
| 2 | Medium | Missing context | Whole file | No stack, no supported languages or scripts (the example is Hinglish), no run or setup section, no repo layout. | Reviewers cannot judge feasibility from the entry point. | Add a short "Stack and scope" section and a placeholder "Run locally" section. |
| 3 | Medium | Missing context (security/privacy) | Whole file | The app will store named customers' debts and possibly voice audio. The README says nothing about where data lives, retention, or whether audio leaves the device. | Privacy is a real concern for financial records about third parties. | State the data handling stance or link to the section of `03-architecture.md` that covers it. |
| 4 | Low | Clarity | L7 | Wispr Flow is the development tool, while "the finished product uses its own speech input." | Readers may confuse a build-process tool with a product dependency. | Name the product's speech input explicitly, e.g. browser Web Speech API or a specific STT service, if one has been decided. |
| 5 | Low | Clarity | L3 | The ₹50 sale becomes a "₹30" balance without explanation. | Minor confusion for a first-time reader. | Mention the intervening ₹20 payment, or align the example with `evaluation/cases.csv`. |
| 6 | Informational | Time-sensitive claim | L7 | The build window is given as 27–29 Nov 2026. | This cannot be verified from the repo and may go stale. | Keep the existing "check dashboard" caveat. Consider removing the hard dates. |
| 7 | Informational | Licensing | Whole file | No license is mentioned. | Reuse terms are unclear. | Add a LICENSE file or a one-line note. |

## 4. Security concerns

No secrets, credentials, endpoints or configuration appear in this file. The only security-relevant gap is the absent privacy and data-handling statement (finding #3).

## 5. Documentation claims to verify against other files

- All ten linked files exist (L13–22). Broken links would undermine the index.
- `evaluation/results.csv` is genuinely empty (L22 claims an "empty run log"). If it contains numbers, that contradicts L5's "no measured accuracy."
- `evaluation/cases.csv` covers the sale, payment, correction and balance-explanation cases from L24, plus the "second Raju untouched" check.
- `docs/07-demo.md` is realistic for 90 seconds given the confirmation and disambiguation dialogue.

## 6. Open questions for other files

- **`docs/03-architecture.md`:** Is speech recognition on-device or in the cloud? Is storage local (offline-first) or server-side? What is the authentication model, if any?
- **`docs/04-ledger-and-api.md`:**
  - How is money represented (integer paise or floats)?
  - What is the idempotency or retry design?
  - Are corrections append-only reversals or edits in place? The "why is my balance ₹30" feature depends on an auditable history.
- **`docs/02-design.md`:** How is customer disambiguation presented (e.g., nickname or phone)? What happens if the owner does not confirm or the confirmation is ambiguous?
- **`docs/06-evaluation.md`:** Are the readiness thresholds defined before any results are collected?

### File: `docs/01-product.md` (part 1/1)

# Review: `docs/01-product.md` (Voice-Khata)

## What this file does and its role

This is the **product brief and acceptance specification**. It contains no code. It defines:

- **User and setting (L3):** a single paan-shop owner on one phone.
- **Capability table (L7–16):** six Core items and two Later items, each with an acceptance criterion.
- **Demo constraints (L18):** INR only, amounts up to ₹99,999.99, today or yesterday in Asia/Kolkata, and zero opening balances.
- **Success metrics (L22):** wrong-person saves, reversed directions, and whether the owner can explain a correction.

The rest of the repository should be judged against this file. Its acceptance criteria are the yardstick for README claims, tests and the demo.

## Implied interfaces and data flow

The file references no other files. It does imply this flow:

1. **Voice capture:** Hindi/Hinglish speech recognition.
2. **Intent and entity parsing:** person, amount, direction, date.
3. **Person resolution:** create or select, with nickname disambiguation.
4. **Draft:** read back by text-to-speech, then confirmed, amended or cancelled.
5. **Idempotent persistence:** must survive a refresh.
6. **Ledger:** four entry types, separate receivable and payable sides, editable payments with history.
7. **Query and explanation:** spoken balance with dated contributions.

The persistence wording ("survives reload", "retrying never posts again") suggests a browser or PWA client, likely with local storage. This is **unconfirmed** from this file alone.

## Weaknesses and gaps (specification-level; these are not code defects)

| # | Severity | Category | Location | Evidence | Impact | Recommendation |
|---|---|---|---|---|---|---|
| 1 | Medium | Requirements ambiguity | L12 | "Owner can change an already saved payment, see history" | It does not say whether a correction mutates the record or appends a reversal. This directly affects auditability, the "explain a correction" metric (L22) and the "can be disputed" stance (L18). | Specify append-only corrections (a reversing or adjusting entry linked to the original), with original values kept in the history. |
| 2 | Medium | Requirements ambiguity | L18 | "Show cash received and paid **against credit**" | The phrase can be read several ways: netting rules, display grouping, or a ban on cash-only entries. It is unclear whether a payment larger than the balance is allowed, or whether it creates an advance or flips direction. | Define overpayment behaviour and the sign conventions explicitly. |
| 3 | Medium | Domain modelling gap | L10, L13 | "distinguishes receivable from payable" | It does not say whether one person can be both customer and supplier. If they can, it does not say whether balances are netted or shown separately. | State the netting rule per account. |
| 4 | Medium | Requirements gap | L18 vs L3 | "Start each side at zero" while the paper register is the "baseline" | Existing debts recorded on paper cannot be migrated. Real-world trials would start out of sync with the register. | Allow an "opening balance" entry type, or document this explicitly as a demo limitation. |
| 5 | Low | Incomplete acceptance criteria | L9 | Only the "two matches" case is specified | There is no rule for zero matches without "Naya", fuzzy or phonetic near-matches (Raju/Raaju), or three or more matches. | Add these cases to the criteria. Wrong-person saves are a headline metric (L22), so they matter. |
| 6 | Low | Testability | L11, L13 | "silence… writes nothing"; "explains dated contributions" | There is no silence timeout value. "Explains" has no measurable form, such as which entries are listed or how many. | Define the timeout and the response template or contents. |
| 7 | Low | Validation boundary | L18 | Up to ₹99,999.99; today or yesterday | Behaviour is unspecified for zero or negative amounts, paise precision from speech, and entries made around midnight IST when the device timezone differs. | Specify rejection behaviour. Compute dates in Asia/Kolkata regardless of the device timezone. |
| 8 | Informational | Metrics | L22 | The metrics are named, but there is no target or collection method | Success cannot be judged objectively at the demo. | Add thresholds, for example 0 wrong-person saves in N trials, and describe how they are logged. |

## Security and privacy

- There are no secrets in this file.
- **Potential risk (not a defect):** the brief assumes one owner on one phone (L3) and defers multi-staff access (L16). It never mentions:
  - device-level protection, such as a PIN or app lock;
  - privacy of customer names and debt data;
  - data loss on device loss, given that backup is deferred to "Later" (L16).

  Named debt records are sensitive personal data. The brief should state the demo's threat model and data-retention assumptions.
- Voice audio may be sent to a third-party speech service. The brief does not say whether audio leaves the device. Check the implementation.

## Documentation mismatches and missing context

No mismatches can be confirmed from this file alone. These items need cross-checking:

- **README claims vs. the "Later" tier:** check whether the README claims piecework, sync, backup or multi-language support. Those items are explicitly "Later" here (L15–16).
- **Ledger rule semantics:** the "same account and ledger rules" for pieceworkers (L22) presumes those rules are documented somewhere. They are not defined here.

## Questions requiring other files

1. **Idempotency (L14):** how is "retry never posts again" implemented? Look for a client-generated idempotency key or draft ID with a uniqueness constraint in the persistence or API layer.
2. **Corrections (L12):** does the ledger model mutate entries in place or append adjustments? Is history stored?
3. **Disambiguation (L9):** what matching algorithm is used (exact, fuzzy, phonetic)? Is the nickname uniqueness rule enforced?
4. **Speech:** where does speech recognition and synthesis run (browser Web Speech API, a cloud service, on-device)? Where are keys configured?
5. **Validation (L18):** are the amount cap, date window and timezone validated server-side, client-side, or both?
6. **Tests:** are there tests mapping one-to-one to the eight acceptance rows, especially the reversed-direction and wrong-person cases?
7. **Amend vs. cancel (L11):** is the confirmation flow a state machine that guarantees nothing is written before an explicit confirmation?

## Overall

This is a clear, well-scoped brief. The single-user constraint, the demo limits and the focus on trustworthy explanations (wrong-person saves and reversed directions) are strong hackathon positioning.

The main gaps are:

- correction and audit semantics;
- overpayment and netting rules;
- the absence of opening balances;
- under-specified disambiguation edge cases.

All of these affect the stated success metrics directly.

### File: `docs/02-design.md` (part 1/1)

# Review: `docs/02-design.md` (Voice-Khata)

## What this file does

This is the interaction and visual design spec for a voice-first shop ledger ("khata"). It contains no code. It defines:

- **Session lifecycle** (line 3): mic permission on first tap, multi-turn session, stop on "band karo", backgrounding, 20 s inactivity, or a tap.
- **Seven UI states** (lines 7–15): Ready, Listening, Resolving a person, Reviewing, Saved, Account, Unavailable.
- **Confirmation and correction rules** (line 17): only the latest "haan" posts; edits to saved entries replay old and new amounts; read-only queries skip confirmation.
- **Ambiguity handling** (line 19):
  - explicit direction prompt, never inferred from the customer/supplier label;
  - up to three alias candidates;
  - owner-chosen distinct labels for new people;
  - no compulsory phone numbers.
- **Visual and accessibility requirements** (lines 23–25): 18 px body text, 48 px targets, tabular digits, Devanagari fallback, theme tokens, no colour-only meaning, 360 px / 200% zoom / screen-reader / reduced-motion checks, a voice-parity button for every action, quiet mode, and half-duplex audio.

## Role and relationships

This document is the behavioural contract the implementation should follow. Expect it to map to:

- a conversation state machine;
- an utterance parser (amount, direction, person);
- a person/alias resolver;
- a ledger write path with confirmation gating;
- an account query/readback path.

I cannot verify any of these without the source files.

## Strengths

- **Confirm-before-post with last-utterance-wins** (line 17) is the right safety model for spoken financial entry.
- **"Never infer direction from the customer/supplier label"** (line 19) avoids a classic sign-error bug.
- **Half-duplex audio** (line 25) avoids the app transcribing its own TTS.
- **Separate "milna hai" / "dena hai" totals labelled in words** (lines 14, 23) avoids confusing signed balances.
- **Accessibility parity and a quiet/overheard-balance warning** (line 25) are unusually thorough for a hackathon project.

## Findings (design gaps, not confirmed code defects)

| # | Severity | Category | Location | Evidence | Impact | Recommendation |
|---|---|---|---|---|---|---|
| 1 | Medium | Reliability / data integrity | L15, L17 | "Unavailable" shows "current draft status" for save errors. There is no rule for an *unknown* outcome, such as a timeout after the request was sent. There is also no rule for a repeated "haan" or a user retry. | A user retry after an ambiguous network failure can create **duplicate ledger entries**. | Specify a client-generated idempotency key per draft. Add a "save status unknown → verify before retry" state. A second "haan" after save must be a no-op. |
| 2 | Medium | Data integrity / auditability | L13, L14, L17 | "correct the entry", "pichhli payment sudharo" and "saved edit" are described. The doc does not say whether an edit overwrites the entry or appends a reversal. | Silent overwrites destroy the audit trail. That matters when disputes with customers arise, which is the core use case of a khata. | State that edits are append-only, for example a correction entry linked to the original with the old value retained and visible in Account history. |
| 3 | Medium | Correctness (speech → money) | L17, L19 | Example "tees nahin, bees" shows Hindi numerals are acoustically confusable (tees/bees, pachaas/pachpan, etc.). The doc gives no guidance on large-amount sanity checks, "dedh sau"/"dhai hazaar"/lakh forms, or rupee vs. paise. | Misheard amounts are the highest-impact error class. Readback is the only safeguard, and users under load tend to "haan" reflexively. | Define the supported number grammar. Read amounts both as digits and in words. Add extra confirmation above a threshold or for unusually large amounts relative to account history. |
| 4 | Medium | Security / privacy (authorization) | L3, L14 | Voice queries such as "Kal ka sunao" read balances aloud. No app lock, PIN, or speaker restriction is mentioned. | On a shared shop phone or counter device, anyone nearby can query or edit accounts by voice. | Add an app-lock or PIN requirement for edits and readback. At minimum, document the threat model and its acceptance. |
| 5 | Medium | Privacy / data handling | L3 | The only privacy detail is "explain microphone use and request permission". The doc does not say where ASR runs (on-device vs. cloud), whether audio or transcripts are stored, or for how long. | The project may send customer names and amounts to a third-party ASR without disclosure. It also leaves the README's privacy claims (if any) unverifiable. | Document the ASR provider, data flow, retention, and whether raw audio is persisted. Cross-check against the implementation. |
| 6 | Low | Privacy / UX | L3 | After the first tap, "A short session can then handle follow-up turns without tapping", ending only after 20 s of inactivity. | The mic stays open between turns and can capture unrelated conversation. Background speech can also keep the session alive indefinitely. | Use a persistent, unmistakable mic-on indicator, which line 3 already requires. Add a hard maximum session length. Ignore low-confidence utterances for the keep-alive. |
| 7 | Low | Ambiguity | L14 | "pichhli payment sudharo" (correct the last payment) does not say which payment when there are several types, people, or days. | The wrong entry could be targeted for edit. | Require readback of the target entry (person, amount, date) before entering correction flow. Line 17 partially covers this. |
| 8 | Low | Spec clarity | L19 | "If audio and receipt differ, leave the draft editable." It is unclear what "receipt" means before saving, and which source is authoritative. | Implementers may resolve conflicts inconsistently. | Define "receipt" (on-screen card? transcript?) and the precedence rule. |
| 9 | Low | Accessibility | L3, L25 | The 20 s inactivity timeout is fixed. | This conflicts with WCAG 2.2.1 (Timing Ad

### File: `docs/03-architecture.md` (part 1/1)

# Review: `docs/03-architecture.md`

## What this file does

This is the system architecture design document for Voice-Khata, a voice-driven Hindi/Hinglish credit ledger ("khata") for shopkeepers. It covers:

- **Stack:** React/TS mobile web, one Node/TS service, SQLite, an STT adapter, and device or hosted TTS.
- **Flows:** a flowchart and a sequence diagram showing the speech → draft → confirm → ledger flow.
- **Policies:** trust boundaries and failure paths.

Line 3 says **"Proposed stack"** and "single-instance prototype." The document describes intent, not implementation. Every claim below must be checked against the code. I have only this file, so I cannot confirm whether any of it is implemented.

## Key interfaces and data flow

| Stage | Described behavior | Lines |
|---|---|---|
| Client → Session API | Short audio recording per turn | 8, 30 |
| API → STT provider | Sends "audio only"; provider keys stay server-side | 3, 9 |
| Parser | Small intent vocabulary covering Devanagari digits, Roman Hindi and currency words; unknown input triggers a question | 21 |
| Resolver | Person disambiguation and amount checks | 12, 31–34 |
| Draft | Versioned (e.g. "Draft v2"); readback to UI | 13–14, 34 |
| Confirm | Draft ID + version + idempotency ("request key"); atomic commit | 36–37 |
| Optional LLM | May propose fields behind the same validator; never posts or computes balances | 21 |
| Sessions | Signed cookie (Secure/HttpOnly/SameSite) with server-assigned shop ID; origin check on writes | 42 |
| Demo | Isolated shop per visitor; 24h expiry; scheduled cleanup | 42 |

Overall this is a sound design. It confirms before writing, uses idempotent commits, scopes data to a shop derived server-side, keeps logs minimal, and keeps the LLM out of the authoritative path.

## Weaknesses and inconsistencies (design-level)

### 1. Medium — Flowchart contradicts the stated session-check rule (lines 15 vs 21)
- **Category:** Documentation / architecture.
- **Evidence:** The flowchart routes `UI --> Ledger` directly, bypassing `API`. Line 21 says "Every request, including confirm, passes session and shop checks."
- **Impact:** An implementer could expose the ledger write path without the session middleware. This is the highest-value write path.
- **Recommendation:** Route confirm through `API`/session in the diagram. Verify in the code that the confirm handler sits behind the same auth middleware.

### 2. Medium — Two undefined version concepts (lines 34, 36, 44)
- **Category:** Concurrency / logic.
- **Evidence:** The document refers to both a "Draft v2" draft version and an "account version" that a second tab sees as changed. It never defines how the two interact, or whether confirm checks both.
- **Impact:** If only the draft version is checked, a stale balance readback can be committed after another tab posts. That breaks the "review the new balance" guarantee.
- **Recommendation:** Specify that confirm requires a matching draft version **and** an account version captured at readback. Verify both inside one SQLite transaction (e.g. `BEGIN IMMEDIATE`).

### 3. Medium — Idempotency key semantics unspecified (lines 36, 44)
- **Category:** Reliability.
- **Evidence:** The document mentions a "request key" and "retry the same confirmation key or retrieve the receipt," with no further detail.
- **Missing details:**
  - The key's scope (per shop or per session).
  - Its uniqueness constraint.
  - How long it is retained.
  - What happens when the same key arrives with a different payload.
- **Impact:** Duplicate ledger entries on retry, or cross-shop key collisions.
- **Recommendation:** Add a unique index on `(shop_id, idempotency_key)`. Store the receipt with the key. Reject a reused key whose payload differs.

### 4. Medium — No correction or reversal flow
- **Category:** Product / data integrity.
- **Evidence:** The document has no mention of undo, edit, or void for posted entries. Voice input makes misrecognition likely.
- **Impact:** Mistaken entries would need direct DB edits, or the app would need mutable rows. Either undermines the ledger's audit value.
- **Recommendation:** Define append-only reversal entries and a spoken "galat tha / cancel last" intent.

### 5. Low — Offline failure path is internally inconsistent (line 44)
- **Category:** Documentation.
- **Evidence:** The failure path says "No network before submitting audio: keep the visible transcript if available." Transcripts come from the server-side STT (lines 9–10). Before submission, no transcript exists unless the client does local recognition, which is not described.
- **Recommendation:** Say "keep the recording/last draft" instead, or document client-side recognition.

### 6. Low — Credit direction and amount rules unspecified (lines 12, 29, 34)
- **Category:** Logic / validation.
- **Evidence:** The sequence diagram maps "udhaar diya" to "owes you." The document never states the sign convention for "udhaar liya", payments received, or partial payments. "Amount checks" gives no bounds (zero, negative, maximum, paise).
- **Recommendation:** Document the intent → debit/credit mapping and amount limits. Check that tests cover the opposite-direction phrases.

### 7. Low — Parser context is ambiguous (lines 21, 33)
- **Category:** Documentation.
- **Evidence:** Line 21 says "Only transcripts for the current turn reach the parser." The clarification answer ("Auto wale") only makes sense with draft context.
- **Recommendation:** Clarify that draft state, not prior transcripts, is passed to the resolver.

### 8. Low — SQLite durability and cleanup on a single instance (l

### File: `docs/04-ledger-and-api.md` (part 1/1)

# Review: `docs/04-ledger-and-api.md` (Voice-Khata)

**Scope:** This is a design and specification document. It is not code. Line numbers are approximate and counted from the supplied content. Nothing here has been checked against an implementation. Line 34 itself says the API is a "proposed implementation contract".

## 1. What this file does and its role

This file is the core domain and API contract for a voice-driven shop ledger ("khata"). It defines:

- **Data model (L5–13):** Shop, Person, Draft, Entry and Confirmation records.
- **Money semantics (L15–30):** two balances per person (receivable and payable), never netted.
- **Corrections model (L30):** append-only reversal plus replacement.
- **API (L32–53):** six `/api/v1` routes and a preview example.
- **Confirmation and idempotency rules, including voice confirmation (L51–53).**

The central design is a **draft → preview → explicit confirm → immutable entry** pipeline with optimistic versioning and idempotency keys. This is a sound, safety-oriented design for voice input, where speech-to-text (STT) or LLM misreads are expected.

**Key relationships:**

- Draft references Person and its `expected person version`.
- Entry references a Confirmation and an optional reversal target.
- Confirmation is unique per (shop, request key) and per draft.
- An external "provider" (L53, presumably STT or an LLM) sits behind `POST /turns`.

## 2. Strengths (brief)

- **Integer paise** money handling, with explicit rejection rules (L26).
- **Separate receivable and payable balances** with a clear delta table (L19–24).
- **Strong ledger integrity:**
  - immutable rows;
  - reversals instead of updates;
  - a unique reversal-target constraint;
  - cross-shop foreign-key checks (L10, L13, L30).
- **Careful commit order:**
  - an idempotency pre-check, then a recheck inside the transaction;
  - fingerprint comparison;
  - distinct status codes 409, 410, 422 and 503 (L53).
- **Fuzzy or romanized name matches** require user selection, not automatic resolution (L13).
- **Spoken "yes"** must be an explicit affirmative bound to the session, draft and version (L51).
- **A concrete fixture** that can act as an acceptance test (L28). The arithmetic checks out: 50 − 30 = 20; correcting the payment to 20 gives 30; the separate payable is 80.

## 3. Weaknesses and specification gaps

### F1: Reversal entry representation is undefined
- **Severity:** Medium
- **Category:** Data model / logic
- **Location:** L10, L19–24, L30
- **Evidence:**
  - Entry has a "type" and a "positive integer paise" amount.
  - Only four canonical types exist.
  - Corrections "append a reversal… using the exact opposite deltas of the target type."
- **Problem:** A reversal row cannot express negative deltas under these constraints. The spec does not say whether there is a `REVERSAL` type, whether reversals inherit the target's type with a flag, or how balance derivation treats them. "Active entry" is also undefined: is it an entry not targeted by a reversal, and not itself a reversal?
- **Impact:** Implementers may double-count reversals, allow reversal-of-reversal, or derive incorrect balances.
- **Recommendation:**
  - Define reversal rows explicitly, for example `reversal_of` NOT

### File: `docs/05-delivery.md` (part 1/1)

# Review: `docs/05-delivery.md` (Voice-Khata)

## What this file is

This is a **solo build and release plan** for a hackathon submission. It contains:

- A time-boxed schedule from 27 to 29 Nov (lines 5–12).
- Dependencies to check in the first hour (line 14).
- A deployment, smoke-test, recovery and monitoring checklist for "the proposed app" (lines 16–22).
- A cut order for scope if the build falls behind (line 24).

It is **not evidence of implementation**. It describes intent only. Every feature it names must be verified against code, including:

- ledger functions and receipts
- nickname resolution
- pending/review/confirm state
- Hindi/Hinglish transcription
- the health endpoint
- tenant isolation tests

## Relationships and interfaces it implies

**Architecture**
- A single Node service that serves a bundled client.
- SQLite on a persistent volume.
- An external speech provider that needs a credential and has a quota.
- HTTPS hosting.

**Configuration** (line 18) comes from a git-ignored env file containing:
- speech key
- session signing secret
- origin
- DB path
- demo session TTL

**Package scripts:** `dev`, `migrate`, `test`, `build` (line 18).

**Health endpoint:** unauthenticated, returns only ready/unready, and requires writable storage (line 19).

**Core domain flows:**
- credit, debt, part payment, correction
- idempotent duplicate confirm
- tenant/session isolation
- ambiguous name ("bare 'Raju'") never auto-posts (lines 7–8)

**Seed data:** Raju Auto, Raju Dairy, Shyam Supplier (line 7).

## Findings

### 1. Rollback conflicts with forward-only migrations
- **Severity:** Medium
- **Category:** Reliability / Deployment
- **Location:** lines 19, 21
- **Evidence:**
  - Line 19 says "Apply migrations before serving."
  - Recovery (line 21) says "deploy the previous compatible build."
  - There is no policy for down-migrations or backward-compatible schema.
- **Impact:** A rollback after a schema-changing migration can run the old build against a newer schema. That risks failures or corrupted ledger writes.
- **Recommendation:**
  - Take a SQLite snapshot *before* each migration.
  - Document that a rollback means restoring the snapshot together with the previous build.
  - Alternatively, require additive-only migrations during the event.

### 2. No abuse or cost controls on anonymous sessions and the speech endpoint
- **Severity:** Medium
- **Category:** Security / Cost
- **Location:** lines 14, 19–20
- **Evidence:**
  - The demo uses disposable, unauthenticated sessions (line 20).
  - A speech provider "with quota" is a dependency (line 14).
  - The only stated limits are "upload limits."
  - Rate limiting, maximum audio duration and per-session caps are not mentioned.
- **Impact:** A public demo link lets anyone create sessions and exhaust the speech quota or budget. That could break the live judging demo.
- **Recommendation:**
  - Add per-IP and per-session rate limits.
  - Cap audio length and size.
  - Cap session creation.
  - Add a provider spend or quota alert.

### 3. Audio retention and third-party data flow not addressed
- **Severity:** Low–Medium
- **Category:** Privacy
- **Location:** lines 9–10, 22
- **Evidence:**
  - Line 10 mentions "privacy/expiry controls."
  - Line 22 says monitoring runs "without payloads."
  - Neither covers whether raw audio is stored server-side, or what the speech provider retains.
- **Impact:** Voice recordings of shopkeepers' financial transactions go to a third party. Claims about privacy or expiry could overstate actual protection.
- **Recommendation:**
  - State explicitly whether audio is persisted, and for how long.
  - Document the provider's data-retention setting.
  - Disclose this in the UI or README.

### 4. Session cookie and origin hardening unspecified
- **Severity:** Low
- **Category:** Security configuration
- **Location:** line 18
- **Evidence:**
  - A "session signing secret" and "origin" are configured.
  - Cookie flags (HttpOnly, Secure, SameSite) and CSRF/origin enforcement on state-changing endpoints (confirm, correct) are not mentioned.
- **Recommendation:**
  - Verify these flags and checks in the server code (see questions below).
  - Document them in the checklist.

### 5. Backup strategy is ambiguous
- **Severity:** Low
- **Category:** Documentation consistency
- **Location:** lines 21, 24
- **Evidence:**
  - Recovery depends on "a verified backup" (line 21).
  - Line 24 defers "adding backups for real shops" until after the event.
- **Impact:** It is unclear whether any automated backup exists for the demo deployment.
- **Recommendation:** State plainly that demo backups are manual online snapshots, and say when they are taken.

### 6. Language scope wording may mislead
- **Severity:** Low
- **Category:** Documentation consistency
- **Location:** lines 9, 24
- **Evidence:**
  - Line 9 plans Hindi/Hinglish transcription.
  - Line 24 defers "multilingual parsing."
- **Impact:** Readers may infer broader language support than the parser has. The likely scope is Hindi/Hinglish only.
- **Recommendation:** Clarify the supported languages for both transcription and parsing.

### 7. Schedule risk
- **Severity:** Informational
- **Category:** Delivery
- **Location:** lines 3, 9, 12
- **Evidence:**
  - Total planned time is about 17–18 hours.
  - Real-device mic, Hindi transcription, readback and error states get only 4 hours (line 9).
  - Final packaging happens on deadline day, and no explicit cutoff time is recorded. The plan says only "check the dashboard cutoff in IST."
  - No year is given.
- **Recommendation:**
  - Record the actual cutoff timestamp.
  - Move the clean-device test earlier, before 29 Nov.

### 8. SQLite concurrency settings not mentioned
- **Severity:** Informational
- **Category:** Reliability
- **Location:** lines 14, 19
- **Evidence:** The plan uses a single instance with SQLite and states idempotent "duplicate confirm" as a requirement. It does not mention WAL mode, a busy timeout, or a uniqueness constraint backing idempotency.
- **Recommendation:** Confirm that idempotency is enforced at the database level, for example with a unique confirm or request key.

## Positive notes

- Testable exit criteria for each block, including tenant isolation, duplicate confirm, and ambiguous names never posting.
- A minimal health endpoint that leaks nothing.
- Secrets kept in a git-ignored env file.
- Payload-free monitoring.
- An explicit ban on substituting scripted transcripts, and clear labelling of any video fallback.
- Use of SQLite's supported online backup mechanism.
-

### File: `docs/06-evaluation.md` (part 1/1)

# Review: `docs/06-evaluation.md`

## Purpose and role

This file is a **proposed internal release-gate and evaluation protocol** for Voice-Khata, a voice-driven ledger ("khata"). It does not describe implemented behavior and contains no code. It defines:

- **Test procedure** (L7–11): fixtures, parser-first runs, 30 live voice trials, what data to capture, and how to count failures.
- **Metric and gate table** (L13–21).
- **Stop-release conditions** (L23).
- **Evidence-retention list** (L25).

L3 and L25 correctly frame these as proposals, not results or user research. The doc says all measurements start as "not run."

## Dependencies and relationships

**Linked artifacts.** The doc links `../evaluation/cases.csv` (acceptance cases and oracle) and `../evaluation/results.csv` (results sheet) at L7. I cannot confirm from this file that either exists or is populated.

**Implied system interfaces.** The protocol assumes these exist; none are verified here:

- A text parser and a ledger layer that can be exercised without speech (L8).
- An API usable for replay, concurrency and storage-failure tests (L8).
- Some form of idempotency or deduplication ("no duplicate," L20).
- A confirmation or approval step before writes (L16).
- A per-shop data boundary (L23, "cross-shop disclosure").
- Amounts stored as integer paise (L10).
- An external speech provider ("note network and provider," L19).

## Findings

### 1. Cross-shop isolation is a stop-release condition but has no gate
- **Severity:** Medium
- **Category:** Test coverage / security
- **Location:** L23 vs. table L15–21
- **Evidence:** "Cross-shop disclosure" and "unauthorised write" are stop-release failures. No metric row or protocol step describes how tenant isolation or authorization is tested. L8 mentions only replay, concurrency and storage failure as technical cases.
- **Impact:** The most severe security failures may never be exercised, so a "pass" would be unfounded.
- **Recommendation:** Add explicit cases with two shops/accounts:
  - Read and write attempts across shop IDs.
  - Unauthenticated or expired-session requests.
  - Direct API calls that bypass the UI confirmation step.

### 2. Sample sizes are too small for the claims the gates imply
- **Severity:** Low
- **Category:** Methodology
- **Location:** L17, L18, L19
- **Evidence:**
  - "p95 ≤6 s over 30 trials" (L19) means p95 is effectively the 2nd-worst sample.
  - 27/30 with three speakers (L17) has a wide confidence interval.
  - The 8/9 listener test (L18) uses 9 data points.
- **Impact:** A passing result has limited statistical meaning. Readers may over-interpret it.
- **Recommendation:** Report raw counts and per-speaker breakdowns, and state the interval or limitation. L4 and L25 partly do this already; extend it explicitly to latency.

### 3. Ambiguous terms weaken reproducibility
- **Severity:** Low
- **Category:** Documentation clarity
- **Locations and issues:**
  - **L20, "both ledgers unchanged on denial":** "both ledgers" is undefined. It could mean shop and customer, or the selected and untouched accounts from L11.
  - **L19, "end of speech":** No measurement method is given (VAD event, button release, or manual stopwatch).
  - **L9, "A phone plus the device used for judging":** Unclear whether these are two devices or one.
  - **L9, noise and code-switching mix:** The quiet/noisy split and code-switching share are unspecified.
  - **L21, Usability:** The number of users is unspecified.
  - **L18, listeners:** Unclear whether listeners are the speakers or independent people.
- **Recommendation:** Define each term and add the needed fields to the `results.csv` schema.

### 4. Privacy and retention gaps
- **Severity:** Low
- **Category:** Privacy / data handling
- **Location:** L10, L19, L25
- **Evidence:**
  - Only pilot-user raw audio has a "deletion plan" (L10).
  - Retained screen recordings and failed-utterance transcripts (L25) have no retention period.
  - L19 implies audio goes to a third-party speech provider, but consent wording does not mention third-party processing.
- **Impact:** Pilot consent may be incomplete if audio leaves the device or app.
- **Recommendation:**
  - State the speech provider in consent text.
  - Define retention and deletion for all artifacts.
  - Ensure screen recordings use synthetic data only.

### 5. No adversarial or out-of-vocabulary input cases
- **Severity:** Informational
- **Category:** Test coverage
- **Location:** L9, L16
- **Evidence:** The ten tasks per speaker are all legitimate intents. L16 covers "mistaken recognitions," but there is no case for:
  - Hostile or instruction-like utterances, which matter if an LLM parses speech.
  - Extreme amounts, zero or negative values, or overflow.
- **Recommendation:** Once the parser implementation is known, add boundary-amount and injection-style utterances to `cases.csv`.

### 6. Open action item
- **Severity:** Informational
- **Category:** Process
- **Location:** L3
- **Evidence:** "Copy any dashboard-only criteria into the submission checklist before upload." There is no evidence here whether this was done.

## Strengths

The protocol has good engineering discipline:

- It forbids assumed speedups (L21).
- Original failures are kept after retries (L11, L23).
- Ledger state is inspected, including untouched accounts (L11).
- Amounts are measured in paise (L10).
- An acknowledgement without a durable commit is a stop-release failure (L23).
- Scripted targets are explicitly not presented as user research (L25).

## Security concerns

- No secrets or credentials appear in this file.
- The security-relevant issues are the missing isolation and authorization tests (Finding 1) and the consent and retention gaps (Finding 4).

## Questions requiring other files

1. **`evaluation/cases.csv` and `evaluation/results.csv`:**
   - Do they exist?
   - Do the cases cover replay, concurrency, storage failure and cross-shop access?
   - Does the results schema capture every field listed in L10?
   - Are results still "not run," or do they contain real data?
2. **README or submission docs:** Do they claim accuracy, latency or speed results that this protocol says have not been measured?
3. **Ledger and API code:**
   - Is money stored as integer paise?
   - Is there an idempotency key or replay protection?
   - Are writes transactional, with no acknowledgement before commit?
   - Is confirmation enforced server-side rather than only in the UI?
4. **Auth and data model:** How is a "shop" scoped, and are queries filtered by shop ID?
5. **Speech integ

### File: `docs/07-demo.md` (part 1/1)

# Review: `docs/07-demo.md`

## Role of this file

This is a demo script and submission checklist, not executable code. It covers:

- a theme and pitch (line 3),
- a timed 90-second live run (lines 5–14),
- a fallback for judge-chosen numbers (line 16),
- a submission packet checklist (line 18),
- talking points for judges (line 20).

It implicitly claims these product capabilities:

1. Hindi/Hinglish voice input, with an online speech dependency (line 20).
2. Disambiguating customers who share a name via nicknames such as "Raju Auto" and "Raju Dairy".
3. A confirmation step before any entry is saved.
4. Debt direction: receivable ("udhaar diya") versus payable ("udhaar liya").
5. Voice correction of a previous entry, with the edit kept visible in history (an audit trail).
6. Explanation of how a balance was reached.
7. Per-customer separate ledgers.

None of these can be verified from this file. Each needs checking against the implementation.

**Arithmetic check:** The numbers are consistent. ₹50 sale − ₹30 payment = ₹20 (line 11). After correcting the payment to ₹20, the balance is ₹30 (line 12). The query at line 13 also uses ₹30.

## Findings

### 1. The scripted run does not show debt direction, even though judges are told it will
- **Severity:** Medium
- **Category:** Documentation / demo completeness
- **Location:** Line 20 vs lines 8–14 and line 16
- **Evidence:** Line 20 says "Demonstrate disambiguation, debt direction and balance explanation." The 90-second run only shows receivables. The payable flow ("Shyam se assi ka maal udhaar liya") is optional: "Include this in a longer recording if time allows" (line 16).
- **Impact:** Judges are promised a differentiator they will not see live.
- **Recommendation:** Do one of the following:
  - Fit a short payable step into the run, for example by shortening the zero-balance check at lines 13–14.
  - Change line 20 to say debt direction is shown only in the recording.

### 2. "Pichhli payment" is ambiguous unless context is carried over
- **Severity:** Medium (demo risk; whether it is a product defect depends on the code)
- **Category:** Logic / edge case
- **Location:** Line 12
- **Evidence:** The utterance names no customer: "Pichhli payment tees nahin, bees thi."
- **Impact:** Correct resolution depends on how "previous payment" is resolved, for example:
  - the last payment globally,
  - the last entry for the active customer,
  - or a request for clarification.
  If the resolver behaves differently, the correction could hit the wrong ledger, or trigger an unscripted question and break the timing.
- **Recommendation:**
  - Confirm the resolver logic in the code.
  - Make the confirmation prompt name both the customer and the entry being edited.
  - Optionally script "Raju Auto ki pichhli payment…" for robustness.

### 3. "tees" and "bees" sound alike, which is a speech-recognition risk at the key moment
- **Severity:** Low
- **Category:** Reliability / demo readiness
- **Location:** Lines 11–13
- **Evidence:** The whole correction narrative depends on telling 30 ("tees") from 20 ("bees").
- **Impact:** A misrecognition could produce a wrong balance on stage.
- **Recommendation:**
  - Keep the read-back confirmation (implied by "Confirm the change").
  - Rehearse on the actual venue microphone.
  - Have the presenter check the spoken read-back before saying "haan".

### 4. The timing is tight for online speech-to-text, text-to-speech and confirmation round-trips
- **Severity:** Low
- **Category:** Demo readiness
- **Location:** Lines 7–14
- **Evidence:** The run needs about 6 voice interactions, including a disambiguation question and multiple confirmations, all over an online speech dependency (line 20), within 90 seconds.
- **Impact:** Network latency could overrun the slots.
- **Recommendation:**
  - Time a rehearsal on venue-like network conditions.
  - Keep the recorded fallback from line 18 ready before going on stage.

### 5. Some instructions are underspecified
- **Severity:** Low
- **Category:** Documentation clarity
- **Location:** Lines 9, 11, 14, 16
- **Evidence:**
  - Line 9 describes an "empty fictional shop" that nonetheless has two pre-existing contacts. It is unclear how they get seeded (a seed script or manual setup?).
  - Line 11 says only "Confirm". The confirmation phrase is not specified, unlike "haan" at line 10.
  - Line 14 says "Open Raju Dairy or ask its balance", which leaves the choice to the presenter.
  - Line 16 gives no guidance on judge-chosen numbers that may fall outside the parser's coverage. Examples include compound or fractional amounts such as "saade teen sau" (350) or "dedh hazaar" (1,500).
- **Recommendation:**
  - Reference the setup or seed procedure.
  - Fix exact confirmation phrases.
  - Document which number forms are supported.

### 6. Possible terminology mismatch: "nickname"
- **Severity:** Informational
- **Category:** Documentation consistency
- **Location:** Line 14
- **Evidence:** The line says "the nickname protected the second ledger".
- **Impact:** It is not confirmed that the data model has a nickname or alias field, rather than simply storing "Raju Auto" as a distinct name.
- **Recommendation:** Align the wording with the actual data model.

## Security / privacy

- No secrets or credentials appear in this file.
- Line 18 correctly advises using fictional names and amounts in public evidence.
- Line 20 discloses the online speech dependency. The disclosure should also state that voice audio, including customer names and amounts, is sent to a third-party vendor. The vendor and its data-retention policy should be named once confirmed from the code or configuration.

## Positive notes

- The script is honest: it does not claim a completion rate before measurement (line 20).
- It requires a recording of a *previous real run* to be clearly labelled as such (line 18).
- It explicitly acknowledges that generic voice ledgers already exist and positions specific differentiators.

## Questions that require other files

1. Does the speech-to-text/NLU pipeline actually ask a disambiguation question for "Raju", and accept "Auto wale" as the answer?
2. How is "pichhli payment" resolved: per customer, globally, or by asking? Is the edit stored as an audit or append-only record, and shown in history?
3. Is there a "how is this balance computed" explanation feature, and does it use corrected values?
4. Is debt direction (diya/liya → receivable/payable) implemented and shown in the UI?
5. Which speech vendor is used, what is the fallback if it fails, and how much latency should be expected?
6. Is there a seed script for the Raju Auto / Raju Dairy demo state?
7. Do the README and other docs make the same claims, especially about multi-device support, offline mode, or measured accuracy?

### File: `docs/08-research.md` (part 1/1)

# Review notes: `docs/08-research.md`

## What this file does

This is a product research and decision log. It has three parts:

- **Evidence table (lines 3–9):** links external sources to product decisions.
- **Design decisions (lines 13–16):** identity scope, cloud speech versus server arithmetic, and how debts are separated.
- **Field-validation plan (line 20):** a script for a short shop visit.

It contains no code, configuration or secrets. Its value to the audit is that it states design commitments the implementation should honour. Several of those commitments can only be checked against other files.

## Commitments the code should honour

| Claim (line) | What must be true in code |
|---|---|
| Server-side exact arithmetic for money (L15) | Amounts stored as integer paise or decimal, never floats. Totals computed on the server, not trusted from the client or the language model. |
| "Account" means a person inside the current shop (L14) | Ledger records scoped by shop. Queries and authorization enforce isolation between shops. |
| Customer and supplier debts kept separate even for one person (L16) | The data model has a role or ledger-type dimension. Balances are not merged. |
| Unallocated payments reduce the total without settling a specific item (L16) | Stated as a "later piecework mode", so it is probably not implemented. Confirm that nothing claims it is. |
| Cloud speech used for the demo (L15); Sarvam named only as a "candidate" (L9) | Identify which speech-to-text provider is actually wired in. |

## Findings

### 1. Name collision with an existing product
- **Severity:** Medium
- **Category:** Product / branding
- **Location:** line 6
- **Evidence:** The project is called "Voice-Khata". The file itself cites an existing commercial product, "VoiceKhata" (voicekhata.com), which already offers voice entries and per-party ledgers.
- **Impact:**
  - Possible trademark or naming confusion.
  - Weakens perceived originality with judges.
- **Recommendation:**
  - Rename the project, or explicitly state the relationship.
  - The file does say to avoid "first-of-its-kind" claims. Check that the README and pitch follow this.

### 2. Core user assumptions are unvalidated (self-disclosed)
- **Severity:** Medium
- **Category:** Hackathon readiness / problem relevance
- **Location:** lines 13 and 20 ("No interviews have been conducted for this plan.")
- **Evidence:** The paan-shop scenario is labelled a "design assumption".
- **Impact:** Any README or pitch claims about user needs are unsupported. The candour here is a strength.
- **Recommendation:**
  - Keep the disclosure.
  - Make sure other documentation does not imply user research took place.
  - Run even one informal session before the demo if possible.

### 3. Privacy of debt data sent to cloud speech is not addressed
- **Severity:** Medium (potential risk)
- **Category:** Security / privacy
- **Location:** line 15
- **Evidence:** The file chooses cloud speech for speed. Audio containing customer names and debt amounts would go to a third party. Consent, retention and data-processing terms are not discussed. India's DPDP Act is relevant here.
- **Impact:** Personal financial data is exposed to an external processor.
- **Recommendation:**
  - Document which provider is used and its retention policy.
  - Add a user-facing disclosure.
  - Verify the API key is held only on the server.

### 4. Spoken balances can expose debts to bystanders
- **Severity:** Low–Medium (potential risk)
- **Category:** Privacy / UX
- **Location:** lines 13 and 20
- **Evidence:** The file identifies the risk that nearby customers hear debts but records no mitigation decision.
- **Impact:** Social embarrassment may deter adoption.
- **Recommendation:** Check whether the app reads balances aloud. If it does, provide a screen-only or muted mode.

### 5. Duplicate names within one shop are unresolved
- **Severity:** Low–Medium
- **Category:** Design gap / data integrity
- **Location:** lines 14 and 20
- **Evidence:** Line 14 handles the same nickname across *different* shops. Same-name customers *within* one shop are only raised as a research question.
- **Impact:** Voice entries could be posted to the wrong ledger.
- **Recommendation:** Verify that the code either enforces uniqueness per shop or forces a disambiguation prompt before recording the entry.

### 6. Offline use and backups are explicitly deferred
- **Severity:** Low (operational risk)
- **Category:** Reliability
- **Location:** line 15
- **Evidence:** "Proper offline recording/sync and durable shop backups need separate design and testing."
- **Impact:**
  - A network failure during the demo breaks the core flow.
  - Ledger data may not be durable.
- **Recommendation:**
  - State this limitation in the README.
  - Have a fallback for the demo, such as recorded audio or a local mock.

### 7. Source citations are thin
- **Severity:** Informational
- **Category:** Documentation
- **Location:** lines 5–9
- **Evidence:** There are no access dates and no quoted excerpts. External links may change or break.
- **Recommendation:** Add access dates and a one-line quote for each source.

## Security concerns

- No secrets or credentials appear in this file.
- The only security-relevant content is the cloud speech privacy exposure (Finding 3) and the tenant-isolation implication of line 14.

## Questions that require other files

1. **Money handling:** Does the backend use integer or decimal types for amounts? Does the language model ever compute totals that are then trusted?
2. **Speech provider:** Which provider is integrated? Is its key only on the server and excluded from the repository?
3. **Shop isolation:** How is a shop authenticated? Is every ledger query filtered by shop ID?
4. **Debt separation:** Does the schema separate customer and supplier ledgers per person?
5. **Duplicate names:** How does the voice flow handle ambiguous or duplicate names? Is there a confirmation step before an entry is committed?
6. **Spoken output:** Does the app read balances aloud, and can that be turned off?
7. **Consistency with the README:** Does the README avoid "first-of-its-kind" and "user-validated" claims?
8. **Hackathon theme:** Line 5 says the brief requires "build by voice". Is there evidence elsewhere in the repository that the build was done this way?

## Skipped files and entries

- `BEDROCK_REVIEW.md` — sensitive/local file
- `evaluation/cases.csv` — unsupported/unrecognized file type
- `evaluation/results.csv` — unsupported/unrecognized file type