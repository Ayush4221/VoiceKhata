# Product brief

**User:** one owner recording transactions on one phone. **Setting:** a busy paan shop where the owner knows customers by name or nickname. **Job:** capture an udhaar sale or supplier purchase as it happens and later explain exactly how much either party owes. The paper register is a useful baseline for comparison.

## Scope and acceptance

| Priority | Capability | Accepted when |
|---|---|---|
| Core | Speak Hindi/Hinglish to add a person or select one | “Naya Raju, cycle wala” creates one confirmed account; “Raju” with two matches prompts for a nickname |
| Core | Record four entry types | Credit sale, credit purchase, money received and money paid each update the correct side of the ledger |
| Core | Hear, amend or cancel a draft | A number, nickname and who owes whom are read aloud; silence or cancellation writes nothing |
| Core | Part-payment and correction | Owner can change an already saved payment, see history and hear the revised balance |
| Core | Ask what and why | Spoken response names the person, distinguishes receivable from payable and explains dated contributions |
| Core | Keep work through a refresh | A confirmed receipt survives reload; retrying its confirmation never posts again |
| Later | Piecework details | Delivery quantity × piece rate, partial payments and optional allocation to bundles; unallocated payments stay unassigned |
| Later | Broader deployment | Multi-staff access, synced devices, imports, shop-wide backup and additional languages after field tests |

The demo handles INR, positive amounts up to ₹99,999.99 per entry and dates of today or yesterday in Asia/Kolkata. Start each side at zero. Show cash received and paid **against credit**. Inventory, actual money transfer, tax billing and lending are separate jobs. The balance is the owner’s record and can be disputed.

## Why this version

Existing voice ledgers already record udhaar. The reason to try this build is to see whether a shopkeeper can trust the answer to “Kaunse Raju ke, kitne aur kyun?” Measure wrong-person saves, reversed directions and whether the owner can explain a correction without help. Extend to pieceworkers using the same account and ledger rules once the shop flow passes.

Existing paper balances cannot be imported into the demo. Start a fresh fictional ledger. For payment limits, two-sided accounts, corrections and date boundaries, use the [ledger contract](04-ledger-and-api.md). The [evaluation protocol](06-evaluation.md) defines success thresholds.
