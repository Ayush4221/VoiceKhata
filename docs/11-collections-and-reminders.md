# Collections and WhatsApp reminders

**Problem.** The app records who owes money; the shopkeeper’s real job is getting paid. Reminders close that loop. The app never messages anyone itself: it prepares text and hands the owner a link they send from their own WhatsApp or SMS.

## Data

| Field | Detail |
|---|---|
| `person.phone` | Optional, E.164 (`+91XXXXXXXXXX`), validated server-side, editable in the account details form. Never required to record entries |
| `reminder` table | `shop, id, person, created_utc, amount_paise_at_send, channel, draft_id`. Records that the owner prepared a reminder; used for “last reminded” and nothing else |

Migration adds `person.phone TEXT` and the `reminder` table with composite key `(shop,id)`.

## Flow

1. Owner says or types “Raju Auto ko yaad dilao” (also “reminder bhejo”, “paise maango”) or taps **Remind** on an account with a receivable.
2. Parser resolves the person with the same nickname rules as entries. Two matches ask “Kaunse?”.
3. If the receivable is zero: “Raju Auto ka kuch baaki nahi hai.” No draft.
4. Server builds a draft of kind `reminder` with the current receivable and the message text; readback: “Raju Auto ko ₹30 ka yaad dilana hai. Bhejun?”
5. On confirm, server stores the reminder row and returns links:
   - WhatsApp: `https://wa.me/<digits>?text=<encoded message>`
   - SMS: `sms:<number>?body=<encoded message>`
   - If no phone is saved: copy-text button only.
6. The client opens the link. Sending stays the owner’s action.

## Message templates

Hindi default, with Hinglish and English choices stored per shop (`shop.locale`). Example: “Namaste Raju ji, {shop} ka hisaab: ₹30 baaki hain. Jab convenient ho, bhej dijiye. Dhanyavaad.” The template uses only the amount, the shop title and the person’s name. It never includes entry details, other balances or the word “overdue”.

## Bulk follow-up (voice)

“Kisko yaad dilana hai?” reads the top three receivables from the dashboard ([doc 12](12-dashboard-and-insights.md)): name and amount. “Pehle ko” or “teeno ko” creates one reminder draft each, confirmed one at a time. No batch sending.

## Safety and privacy

- Phone numbers are personal data of third parties: store only when the owner enters them, show them only to that shop, include them in export and in account deletion ([doc 15](15-auth-and-account-lifecycle.md)).
- Never place phone numbers or messages in logs or URLs the server sees; links are built in the client from the receipt.
- Limit 30 reminder drafts per hour per shop.
- The message states a balance the owner can dispute; keep wording neutral and polite.

## API

`POST /api/v1/people/:id/reminders` → creates a draft (`kind:'reminder'`), same confirm path as entries (`/drafts/:id/confirm`, idempotency key). Receipt includes `whatsappUrl`, `smsUrl`, `text`.

## Acceptance

| Case | Expected |
|---|---|
| Receivable ₹30, phone saved | Readback, confirm, WhatsApp link with ₹30 text |
| Receivable zero | Spoken answer, no draft |
| No phone | Copy-text only; no link |
| Two Rajus | Clarification before any draft |
| Confirm retried | One reminder row; same links |
| Balance changes between preview and confirm | Confirm rejected; owner reviews the new amount |
