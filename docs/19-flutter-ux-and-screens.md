# Flutter UX, design and screens

The user is a busy shopkeeper, often standing, one-handed, in noise, with a possibly low-end Android phone. The app must read as a ledger book first, with voice as the fast path. Existing voice rules are in [doc 02](02-design.md); this doc adds the native screen specification.

## Principles

1. **One big action per screen.** Home has the mic; account detail has Remind; a preview has Save.
2. **Confirm before save, always.** The readback card shows person, direction, amount and date in large type. Save is never the default focus.
3. **Numbers are the hero.** Amounts use tabular figures at 28 sp or larger, Indian digit grouping (₹1,25,000).
4. **Colour never carries meaning alone.** Receivable and payable use distinct icons and words (“You will receive” / “You will pay”) plus colour.
5. **Thumb zone.** Primary buttons sit in the bottom third. Minimum touch target 48 dp, 56 dp for Save and mic.
6. **Hindi first.** Default language follows device locale; every screen is reviewed in Hindi for text length.

## Design tokens

| Token | Value / rule |
|---|---|
| Palette | Warm paper background, deep green for receive, terracotta for pay, charcoal text; one accent for the mic. Check contrast ≥ 4.5:1 for text and 3:1 for icons in light and dark mode |
| Type | System font with a Devanagari-capable fallback (Noto Sans Devanagari bundled for consistent rendering); body 16 sp, numbers 28–36 sp; respect system font scaling up to 200% |
| Spacing | 4 dp grid; screen padding 16 dp |
| Shape | 12 dp cards, 28 dp pill buttons |
| Motion | Under 200 ms; respect “remove animations” |
| Theme | Light and dark, following the system |

## Navigation

Bottom bar with four tabs: **Home**, **Accounts**, **Reminders**, **Settings**. A floating mic button appears on Home and Accounts. Auth, onboarding and the voice sheet sit outside the tab shell.

## Screens

| Screen | Content | States to design |
|---|---|---|
| Welcome / Sign in | Logo, email, password (show/hide), Sign in, Create shop, Try sample shop (if enabled), privacy line | Loading, wrong password, rate limited, offline |
| Create shop | Shop name, email, password with length hint, privacy summary, accept note | Validation, email taken |
| Onboarding (first run) | Three cards: speak an entry, confirm, remind; mic and notification permission asked only on first use | Skippable |
| Home | Receivable and payable cards, today strip, “Who to chase” list, aging bar, mic button | Empty shop, loading skeleton, stale-data banner (“As of 10:42, offline”) |
| Accounts | Search, A–Z list with name, nickname, balance chip; Add account | Empty, no results |
| Add / edit account | Name, nickname (unique, with live check), phone from contacts, language of reminders | Duplicate nickname, invalid phone |
| Account detail | Header with balance; “Why this balance?” expandable explanation; entries newest first with reversal labels; Add entry, Remind | No entries, zero balance, both-sided balance |
| Entry (manual) | Type chips (Credit sale, Payment received, Credit purchase, Payment sent), amount keypad with ₹, note, date (today / yesterday) | Over-balance error, offline queue notice |
| Correction | Existing amount shown; new amount; preview shows “₹30 → ₹20” and the new balance | Stale entry |
| Preview / confirm sheet | Readback, balance after, Save, Repeat, Cancel; same sheet for voice and manual | Expired draft, conflict, duplicate retry |
| Voice sheet | Level meter, live status (Listening, Reading your voice, Checking entry), transcript, clarification chips (e.g. “Raju Auto”, “Raju Dairy”), preview | Mic denied, no speech heard, provider down, offline |
| Reminder preview | Message text, WhatsApp, SMS, Copy | No phone saved, zero balance |
| Reminders tab | People with a receivable, age, last reminded, Remind button | None owed |
| Settings | Language, quiet mode (no spoken readback), app lock, export, sessions, privacy, delete account, version | — |
| Lock screen | Biometric/PIN prompt; privacy cover in recents | Biometric unavailable |

## Voice interaction details

- Mic button toggles a bottom sheet. The sheet shows what the app heard in the original script and the structured preview below it.
- Clarification questions render as large chips the owner can tap or speak.
- A spoken “haan” and the Save button are equivalent; the sheet shows which one was used.
- When quiet mode is on, readback is text only and the mic is push-to-talk.
- Never autoplay audio when the phone is on silent unless quiet mode is off and the owner started the voice turn.

## Accessibility and localisation

TalkBack labels on every control; announce status changes with `Semantics(liveRegion: true)`; support large text, high contrast and switch access; no gesture-only actions. ARB strings carry placeholders for amounts and names. Use the `intl` Indian number format and the Asia/Kolkata calendar day for “today”.

## Empty, error and edge copy

Short, plain, with one action: “No entries yet. Add the first one.”, “Could not reach the server. Your entry is saved on this phone and waits for review.”, “Hindi voice is not installed. Install it or turn on quiet mode.” Never blame the user; never show raw error text.

## Design deliverables

Before building, produce a clickable low-fidelity flow of Home, Voice sheet, Preview, Account detail and Reminder preview, test it with two people, and record the first-time completion of “record ₹50 for Raju Auto”. Use these findings in the results sheet ([doc 16](16-testing-and-submission.md)).
