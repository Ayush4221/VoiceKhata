# Photo of the paper register to ledger (optional)

**Why.** Doc 01 says paper balances cannot be imported. Many owners already keep a notebook. Letting them photograph a page removes the biggest switching cost. This is the strongest optional feature and the first to cut if time is short.

## Flow

1. Owner taps **Import from photo**, takes or chooses one image (JPEG or PNG, up to 4 MB, resized client-side to 1600 px on the long side).
2. `POST /api/v1/imports` uploads the image. The server holds it in memory, sends it to a vision model with a fixed prompt, and discards it. The image is never written to disk or logged.
3. The model returns rows: `{ nameText, amountRupees, direction?, dateText?, note? }`.
4. The server validates and matches rows to accounts, then creates **one draft per row** marked `ready:false` and returns a review table.
5. The owner reviews each row on screen: pick the account (or create one), set direction, fix amount and date, discard or accept. Only accepted rows confirm.
6. Confirmation reuses the normal path: versioned draft, idempotency key, immutable entries. An import batch is one `import_batch` id stored on the entries for audit and undo.

## Validation

- Amount: exact two-decimal rule, max ₹99,999.99; unreadable or ambiguous digits (“5O”) are flagged, not guessed.
- Account match: exact alias first; fuzzy matches are suggestions only. Never auto-create or auto-pick between two matches.
- Direction: if the page does not make it clear, leave it blank and require the owner to choose.
- Dates: today or yesterday only under the demo rule; older rows are imported only as an **opening balance** entry per account, dated today, with the note “Opening balance from paper register” and shown separately in history.
- Limits: 5 imports per shop per day; daily provider cap.

## Opening balances

An opening balance is a normal sale or purchase entry with `note='Opening balance'`, so every total and explanation still derives from entries. The “why” answer reads “Opening balance ₹800 from paper register”.

## Privacy

The photo contains third-party names and amounts. Warn before upload, send only to the configured vision provider, retain nothing, log only outcome and duration, and exclude it from demos except fictional pages.

## Undo

`POST /imports/:batch/undo` creates reversal entries for the whole batch inside one transaction, only if no later correction touched those entries.

## Acceptance

| Case | Expected |
|---|---|
| Clean fictional page of 5 rows | Five reviewable rows; owner accepts four; four entries saved |
| Blurry digit | Row flagged, amount empty |
| Row matches two accounts | Account chosen by owner |
| Confirm retried | No duplicate entries |
| Undo batch | Balances return to the pre-import values; originals stay visible |
| Image over 4 MB or wrong type | Refused with a clear message |
