# Dashboard and insights

**Purpose.** The first screen answers “How much is out there, and who should I chase?” in five seconds. Every number is derived from the ledger by the server; the client only formats.

## Endpoint

`GET /api/v1/dashboard?today=<YYYY-MM-DD optional>` → one response, computed in a single read transaction.

```json
{
  "asOf": "2026-11-27",
  "receivablePaise": 0, "payablePaise": 0,
  "todayPaise": { "sale": 0, "received": 0, "purchase": 0, "paid": 0 },
  "topDebtors": [{ "personId": "", "alias": "", "paise": 0, "oldestOpenDate": "", "ageDays": 0, "lastReminderDate": null }],
  "aging": { "0-7": 0, "8-30": 0, "31-60": 0, "61+": 0 },
  "payableTop": []
}
```

## Definitions

- **Totals** sum per-person receivable and payable. Never net them ([doc 04](04-ledger-and-api.md)).
- **Today** counts active entries dated today in Asia/Kolkata. A corrected entry counts at its replacement amount; reversal rows are excluded.
- **Aging** uses first-in-first-out allocation: payments and received amounts reduce the oldest open sales first. This is a reporting view only; it never changes entries. The age of a person’s balance is days since the oldest unsettled sale.
- **Top debtors** are the five largest receivables, ties broken by older age.
- **Last reminder** comes from the `reminder` table ([doc 11](11-collections-and-reminders.md)).

## Trust score (optional)

Per person: average days from sale to full settlement over the last 10 settled sales, and the share paid within 15 days. Show as “Pays in about 12 days” with a three-bucket label (Quick / Slow / Rarely). Hide until at least 3 settled sales exist. Present it as the owner’s own history, not a credit rating, and never expose it to the customer.

## UI

1. Two cards: **You will receive**, **You will pay**.
2. Today strip: sales, collected, bought, paid out.
3. **Who to chase**: top debtors with age and a Remind button.
4. Aging bar with four segments, each with an accessible text label and value (colour alone never carries meaning).
5. Voice: “Aaj ka hisaab sunao” reads today’s strip; “Sabse zyada udhaar kiska?” reads the top three.

## Daily summary (voice)

“Aaj ₹1,200 ka udhaar diya, ₹800 aaya. Total ₹5,400 milna baaki hai.” Generated from the dashboard response with fixed templates, not a language model.

## Acceptance

| Case | Expected |
|---|---|
| Fixture from K01–K09 | Totals equal the sum of per-account statements |
| Entry corrected | Dashboard shows replacement amount once |
| Sale of ₹50, ₹20 received | Aging shows ₹30 in the sale’s age bucket |
| No entries | All zeros, empty lists, no error |
| Two shops | Each sees only its own figures |
| Test | A property test compares dashboard totals with a brute-force recomputation over random entry sequences |
