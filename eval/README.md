# Scoring

```
npm run db:up
npm run score -- --set tune --runs 3 --label NAME     # paid: needs OPENAI_API_KEY and BID_DESK_LEDGER
npm run score -- --set tune --label NAME --rescore    # free: grades the saved replies again
npm run score -- --set held --estimate                # free: what the run would cost
```

Three systems read each notice: `keywords` (patterns, no model), `one-prompt` (gpt-4o-mini, one call, no quote check) and
`agent` (the same model with two lookup tools and the quote check). `results/` holds every reply and a summary.

## How far to trust the numbers
- The key was written by a language model. A second pass by the same model family agreed on 239 of 240 held answers (license 39 of 40).
  No person has checked it. The key writer is from another model family than the tested model.
- The official due date check is not fully independent: the key's opening-time rule was changed after looking at that field.
- A stated bond or license counts as right when the quote is the key's sentence, part of it, shares six words in a row with it, or is in `accept.json`.
  Any other sentence of the notice is listed apart for a person to judge, and is not counted as right.
- 8 of the 40 held notices resemble a tune notice (`resembles.json`), so the held score is reported with and without them.
  "Resemble" is 70 percent or more of the two notices' five-word runs in common (`score/resemblance.ts`).
- A tool result can include notices posted after the one under review.
- Tuning is recorded in `TUNING.md`.
