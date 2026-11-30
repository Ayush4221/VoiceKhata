# Conversation and screen design

Design for one hand occupied and eyes returning to the counter. Use the owner’s language for confirmations. The first screen offers **Bolkar entry karein** and recent people. On the first tap, explain microphone use and request permission. A short session can then handle follow-up turns without tapping. Show when the mic is on. Stop on “band karo”, backgrounding or five seconds of silence. A tap can always stop it.

## Screens and spoken turns

| State | Main screen / sound | What the owner can do |
|---|---|---|
| Ready | One large microphone button, language control, recent accounts | Start speaking, choose an account or use text |
| Listening | Plain “Sun raha hoon” label, visible Stop, live text if available | Finish utterance or cancel |
| Resolving a person | “Raju Auto ya Raju Dairy?” with distinguishable labels | Say a nickname, “naya Raju”, repeat or cancel |
| Reviewing | Large ₹ amount, nickname, plain direction, resulting balance preview | Say “haan”, “rakam badlo”, “naam badlo”, or “radd karo” |
| Saved | Brief on-screen toast | Ask why, correct the entry or start the next |
| Account | Two separate totals for “aapko milna hai” and “aapko dena hai”; chronological entries | “Kal ka sunao”, “pichhli payment sudharo”, “phir sunao” |
| Unavailable | Explicit mic, network or save error with current draft status | Retry, cancel or open the typed fallback |

**Example correction.** Owner: “Raju Auto ne tees diye.” App: “Raju Auto se ₹30 mile. Save karun?” Owner: “Tees nahin, bees.” App: “Raju Auto se ₹20 mile. Save karun?” Only the latest “haan” can post. For a saved edit, play the old and proposed amounts together and ask again. Read-only queries never need a save confirmation.

**Ambiguous speech.** “Raju pachaas” lacks a direction. Ask “Udhaar diya, udhaar liya, paise mile, ya paise diye?” Never infer direction from the customer/supplier label. With two plausible people, read up to three aliases; ask for another clue if more. New people need an owner-chosen distinct label. Avoid compulsory phone numbers. Before saving, show the proposed amount in digits and read it in words with the currency unit. If the owner disagrees with either, keep the preview editable and require fresh confirmation. A receipt exists only after the server commits.

## Visual specification

A work screen in the style of a shop register: plain ruled rows, the account name at the top, the two balances directly beneath. In review, the proposed entry replaces the list as the main focus. Group the alias, amount and direction together. Use body text from 18 px, tabular digits, a Devanagari-capable system fallback, and 48 px touch targets. Use named theme tokens for paper, ink, focus and action. Label all balances in words; colour alone carries no meaning. Keep focus visible and announcements short. Avoid automatic focus jumps while a person is speaking.

Check at 360 px wide, 200% text zoom, with a screen reader and reduced motion. Mirror every voice action with an accessible button or text field. Provide a quiet mode with on-screen confirmation; remind the owner that spoken balances can be overheard. Mute capture while the app speaks and wait for playback to finish before listening again.

## Interruptions and ambiguous edits

If confirmation was sent but the response was lost, display “Checking whether this entry was saved”. Keep the draft ID, version and request key through refresh. Fetch its status. Show a committed receipt if present; if still reviewable, retry with the same key. If unreachable, retain the unknown state. Another “haan” after success simply repeats the receipt.

Scope “previous payment” to the named or explicitly selected account. With no account, ask for one. If several payments fit the description, offer dated amounts and receipt identifiers. Read the selected person, direction, date, old amount and proposed amount before committing. An unknown name prompts for spelling or explicit account creation.

Before requesting the mic, identify the configured provider and explain when spoken names and amounts leave the device. Use synthetic names for the demo. An unlocked demo session is controlled by whoever holds the device; voice does not authenticate the owner. On the web, cap each mic session at two minutes. Release the microphone after five seconds without speech. Stopping capture preserves the draft until its separate expiry, and the owner can tap **Start mic** to continue it.
