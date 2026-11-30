# System architecture

**Client update:** the primary client is now a Flutter app ([doc 13](13-flutter-app.md)); the React page below is the prototype client. **Prototype stack:** React + TypeScript mobile web client, one Node/TypeScript service, SQLite on a persistent disk, one Hindi/Hinglish speech-to-text adapter. The client uses installed Hindi speech synthesis if available; select and verify a second device or a hosted TTS adapter before the demo. Use HTTPS for microphone access. Provider keys stay on the server. This is a single-instance prototype.

```mermaid
flowchart LR
  Owner -->|speech or tap| UI[Phone web app]
  UI -->|short recording| API[Session API]
  API -->|audio only| STT[Speech provider]
  STT -->|transcript| API
  API --> Parse[Hindi and Hinglish intent parser]
  Parse --> Resolve[Person and amount checks]
  Resolve --> Draft[Versioned draft]
  Draft -->|readback text| UI
  UI -->|confirmed draft version| API
  API -->|authorized confirm| Ledger[Ledger service]
  Ledger --> DB[(SQLite)]
  DB --> Explain[Balance and history queries]
  Explain -->|spoken summary| UI
```

The ledger and explanation modules sit inside the same service. Every request, including confirm, passes session and shop checks. The parser receives the current transcript. For a follow-up, the resolver also receives the authorized draft’s structured fields and candidate IDs so “Auto wale” refers to the pending choice. Use a small vocabulary of intents and number forms first, covering Devanagari digits, Roman Hindi and Indian currency wording. Unknown constructions ask a question. An optional language model can propose fields behind the same validator; it never posts entries or generates balances.

```mermaid
sequenceDiagram
  participant O as Owner
  participant A as App
  participant S as Server
  participant D as Database
  O->>A: Raju ko pachaas ka udhaar diya
  A->>S: Audio turn
  S-->>A: Which Raju?
  O->>A: Auto wale
  A->>S: Answer for this draft
  S-->>A: Draft v2, Raju Auto owes you 50
  O->>A: Haan
  A->>S: Confirm ID and version with request key
  S->>D: Verify and commit atomically
  D-->>S: Receipt
  S-->>A: Receipt and balance
```

**Trust boundaries.** The server assigns shop ID from a signed session cookie (Secure, HttpOnly, SameSite); check origin on writes. A public demo gets a fresh isolated shop per visitor with fictional names. No global writable demo ledger. Enforce upload size/duration and request limits. Drop audio buffers after transcription, omit raw transcripts and names from logs, and review the provider’s retention settings before real-user trials. Demo sessions expire after 24 hours; delete their drafts and ledger together with a scheduled cleanup. Real shop retention/backup requires a separate release decision.

**Failure paths.** Before audio upload, no server transcript exists. Keep the short clip in memory while the page is open for an explicit retry, label it unsaved, and discard it on cancel or exit. Leave any prior server draft unchanged. No promise of offline speech. Lost response after posting: retry the same confirmation key or retrieve the receipt. Database unavailable: never announce success. Two active tabs: the second confirm sees a changed account version and must review the new balance. Clear active mic and discard sensitive drafts on logout. Instrument duration, outcome and error class only.

The [commit contract](04-ledger-and-api.md) owns both version checks, idempotency, reversals and the money rules. Request keys and receipts remain available for the life of a demo shop, including after draft expiry for a committed request. Session expiry denies access immediately, independently of scheduled physical cleanup.
