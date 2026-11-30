# Evidence, decisions and open questions

| Source | What it supports | Product decision |
|---|---|---|
| [Scaler × Wispr brief](https://hackos.scaler.com/wispr/) | Voice as the main input, build by voice, theme and public schedule | Choose livelihoods; demonstrate the whole task by speaking |
| [VoiceKhata features](https://voicekhata.com/features/) | Voice entries and per-party ledgers already exist | Avoid first-of-its-kind claims; evaluate ambiguity, corrections and explanations |
| [Ethical Trading Initiative homeworker guidelines, Annex E](https://www.ethicaltrade.org/sites/default/files/shared_resources/homeworker_guidelines_retailers_0.pdf) | Documented logbook covering quantities, rates, deliveries and pay | Keep piecework as a later trade-specific extension |
| [Indian textile homeworker case study](https://www.cambridge.org/core/journals/data-and-policy/article/distributed-data-network-a-case-study-of-the-indian-textile-homeworkers/72FA37E7521B6A11611B50CAF7B1352F) | Job cards can connect completed work to wages | Add bundle-level attribution when that user group is piloted |
| [Sarvam speech documentation](https://docs.sarvam.ai/api/speech-to-text/faq) | Candidate Indian-language transcription service | Validate actual handset audio, names and number forms before choosing a model |

## Decisions and tradeoffs

- The paan-shop demo is a design assumption. Test whether the owner usually speaks a customer’s name during a sale and whether nearby customers hearing debts would prevent use.
- Define “account” as the person inside the current shop. Two shops can use the same nickname. No phone number, contact import or voiceprint is needed for demo identity.
- Use cloud speech for demo speed and server-side exact arithmetic for financial integrity. Proper offline recording/sync and durable shop backups need separate design and testing.
- Separate customer debts from supplier debts even if one person has both roles. In a later piecework mode attach payments to bundles only on explicit instruction. An unallocated payment can reduce the person’s total without pretending a particular bundle was settled.

## Questions for a short shop visit

Ask permission to use fictional amounts. “Show how you record a sale when two customers have the same name.” “What do you do if someone pays part of an old balance?” “What part would you be comfortable hearing aloud?” Let the owner try an unexpected nickname and amount. Write down exact phrasing, where the app asked twice, and whether they could explain the balance unaided. No interviews have been conducted for this plan.
