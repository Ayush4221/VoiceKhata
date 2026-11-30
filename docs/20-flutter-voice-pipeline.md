# Flutter voice pipeline

How speech goes in and out of the native app. Server rules for turns, drafts and confirmation stay in [doc 03](03-architecture.md) and [doc 04](04-ledger-and-api.md); this doc defines the device side.

## Turn lifecycle

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Requesting: tap mic (first time asks permission)
  Requesting --> Listening: permission granted
  Requesting --> Idle: denied (show manual entry)
  Listening --> Uploading: silence 750 ms or 15 s cap or tap stop
  Listening --> Idle: under 350 ms, discard
  Uploading --> Reading: transcript returned
  Uploading --> Failed: network, 422, 429, 503
  Reading --> Previewing: kind = preview
  Reading --> Clarifying: kind = clarification
  Reading --> Answering: kind = answer
  Previewing --> Saving: owner confirms (tap or "haan")
  Saving --> Receipt
  Failed --> Uploading: retry same clip
  Failed --> Idle: discard
  Receipt --> Idle
  Clarifying --> Listening
  Answering --> Idle
```

## Capture

| Item | Rule |
|---|---|
| Mode | Push-to-talk by default (tap to start, tap or silence to stop). Hands-free listening is a flagged later mode: battery and noise make it risky |
| Format | AAC-LC in MP4 (`audio/mp4`) at 16 kHz mono, or WAV if the provider needs it; one codec in release builds |
| Limits | Max 15 s and 2 MB (matches the server); minimum 350 ms |
| Silence detection | Use the amplitude stream; stop after 750 ms below threshold once speech has started; calibrate the threshold from the first 300 ms of ambient noise |
| Permissions | Request `RECORD_AUDIO` on first mic tap with a one-line reason; if “don’t ask again”, show a button to open settings |
| Interruptions | Phone call, another app taking audio focus, headset unplug, background → stop and discard the partial clip |
| Retention | Clip held in memory only until the server answers; kept for one explicit retry if the upload failed; never written to disk or shared |

## Upload

`POST /api/v1/turns` multipart with `audio`, `durationMs`, `clientTurnId` (UUID per turn, reused on retry), `draftId`, `version`, `key`, `personId`. The app attaches `Authorization`, `X-App-Version`, `X-Client: mobile` through the dio interceptor. Timeout 12 s. Retries only with the same `clientTurnId`, so a lost response returns the cached result instead of calling the provider twice.

## Responses and UI mapping

| `kind` | UI |
|---|---|
| `clarification` | Show question and chips for each choice; mic stays ready |
| `preview` | Preview card with Save, Repeat, Cancel; spoken readback |
| `receipt` | Success state, refresh account and dashboard, haptic tick |
| `answer` | Show text and speak it; if it contains a `statement`, open the account detail |
| `cancelled` | Close the sheet |
| `stopped` | Stop the mic |
| Errors 422 | Show the server message (“Kuch suna nahi. Dobara boliye.”) and re-arm the mic |
| 429 | “Voice limit reached. Type or try later.”, offer manual entry |
| 503 / offline | Keep the clip, show “Retry recording” and the manual form |

## Confirmation rules on device

1. Save is enabled only after a `preview` of the current draft version.
2. Generate a new idempotency key per preview, persist `{draftId, version, key}` before calling confirm, and on any network failure call `GET /drafts/:id` to learn the outcome before retrying.
3. A spoken “haan” goes through the same `/turns` route; the app never infers a confirmation from the transcript locally.
4. While uploading or saving, ignore new mic taps; show a progress state.

## Text to speech

| Item | Rule |
|---|---|
| Engine | `flutter_tts`, language `hi-IN`; choose a Hindi voice if installed |
| Missing voice | Detect with `getVoices`; show a one-time prompt to install the Hindi voice; fall back to text and a visible readback |
| Queueing | One utterance at a time; new readbacks cancel the previous; 12 s watchdog like the web client |
| Echo | Do not start recording until playback has ended and 300 ms has passed |
| Quiet mode | No speech output; push-to-talk only |
| Repeat | Replays the last readback string without a server call |

## Offline and degraded behaviour

Voice always needs the network. When offline, hide the mic, show “Voice needs internet. Use the form.”, and route to manual entry ([doc 21](21-flutter-offline-and-sync.md)). Never substitute a scripted transcript.

## Measurements to log (no payloads)

`record_ms`, `upload_ms`, `server_ms`, `tts_start_ms`, outcome class, retries, app version, device model. These fill the latency columns in the results sheet ([doc 16](16-testing-and-submission.md)).

## Test matrix

| Case | Expected |
|---|---|
| Permission denied | Manual form offered; no crash |
| Two Rajus | One clarification, chips, then preview |
| Loud shop noise | No false start from a short click; clip under 350 ms discarded |
| Network drop at upload | Clip kept; retry posts once |
| Phone call during listening | Recording stops; nothing uploaded |
| Hindi voice missing | Text readback and prompt, no error |
| Double tap on Save | One confirm call; one entry |
