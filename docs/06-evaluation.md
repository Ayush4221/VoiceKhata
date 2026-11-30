# Evaluation protocol

These are proposed internal release gates, not official judging weights. All measurements start as **not run**. The public event describes round-specific evaluation; copy any dashboard-only criteria into the submission checklist before upload.

## Protocol

1. Start from the named fixture for each [acceptance case](../evaluation/cases.csv). Use synthetic people, reset between cases, and record the actual receipt/statement and unexpected writes in the [results sheet](../evaluation/results.csv).
2. Run the inputs through the text parser and ledger first. Then use live speech for all spoken cases. Technical cases (replay, concurrency, storage failure) use the API or a network fault simulation.
3. Gather 30 new voice trials: three consenting speakers × ten tasks. Per speaker include a sale, a purchase, payment in, payment out, duplicate-name choice, new alias, correction, cancellation, partial payment and explanation. Split between quiet and counter-like background noise, and include code-switching. Keep amounts and names different from parser-development examples. No real customer data. A phone plus the device used for judging is the minimum device check.
4. Capture final account ID, direction, amount in paise, spoken response, number of retries, elapsed time and exact ledger state. For pilot users, record raw audio only with explicit agreement and a deletion plan; the log needs no audio. Report sample size and break down quiet/noisy failures.
5. Count fallback typing and builder help as failures for voice-only completion. Clarification requested by the product is allowed. Inspect both the selected and untouched accounts. Repeat a failed case after fixing it, keeping the original result.

| Metric | Method | Proposed gate |
|---|---|---|
| Financial correctness | Compare ledger deltas and receipts to the case oracle | Every scripted case passes; zero wrong-person, wrong-direction, wrong-amount or duplicate commits |
| Ambiguity and approval | Inspect database before/after ambiguous turns, cancels, silence and mistaken recognitions | Zero unconfirmed writes |
| Voice-only completion | Trials completed using speech after initial mic permission / 30 | At least 27/30; disclose failures and number of pilot users |
| Understandable balances | Ask a listener to name the party, amount and reason after the app explains | At least 8/9 correct across three listeners × three questions |
| Response time | From end of speech to first useful clarification/readback, measured on target phone | Median ≤3 s and p95 ≤6 s over 30 trials; note network and provider |
| Session isolation | Run K17 and K29–K31 against both shops; inspect responses and storage | Zero foreign data disclosed, zero unauthorized writes |
| Recovery | Restart/retry/correct under failure fixtures | No lost confirmed record; no duplicate; selected and untouched accounts unchanged on denial |
| Usability | Compare five matched tasks on paper and voice, counterbalance order between users | Report actual time, errors, corrections and preference; no assumed speedup |

**Stop-release failures:** cross-shop disclosure, unauthorised write, wrong-person save, incorrect arithmetic or an acknowledgement without a durable commit. Low recognition accuracy calls for a smaller supported command vocabulary and another voice trial. A successful retry does not erase the first error.

**Evidence to retain:** build identifier, anonymized result sheet, test device and language, dates, failed utterances without personal names, one screen recording and an honest limitations paragraph. Proposed targets and scripted examples are not user research.

## Recording a trial

Use pseudonymous speaker IDs. Per speaker run five quiet and five noisy trials, with at least two code-switched tasks in each condition. Use the target phone plus a second device and record the device used for each trial. Reuse the three speakers for the usability tasks; alternate which method goes first. For comprehension use three listeners who did not dictate the examples. Log the raw counts per speaker, not just the pooled rate.

Measure latency on the client from the final voice-activity end event (or manual recording release, labelled separately) to the start of useful audible feedback. Report failures/timeouts separately and report the denominator for completed timings. For 30 successful timings, nearest-rank p95 is sorted sample 29. These small-sample results describe this pilot only.

Before recording, tell each volunteer the chosen speech provider, what it receives and its verified retention terms. Use fictional accounts. Keep pilot recordings and identifiable utterances only with separate permission and delete local copies within seven days; document provider-side retention separately. Retain only anonymized run metrics. Public demo footage must use fictional data and volunteers who agree to publication.
