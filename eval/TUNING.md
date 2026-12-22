# Tuning, on the 60 tune notices only

No held notice, held reply or held score was looked at. Each round's replies and summary are in `results/tune/keywords-round<n>/` and `results/tune/model-round<n>/`.

## keywords (no model, free)

| round | what changed | right of 60 stated | invented of 240 empty | why |
|---|---|---|---|---|
| 0 | first patterns, from RULES.md and the tune notices | 52 | 5 | |
| 1 | prefer a dated meeting line, skip RSVP and "hosted" lines, do not take the bid opening line as a due date, drop the "certified vendors" pattern | 57 | 1 | the mistakes of round 0 |
| 2 | do not split sentences inside "P.M. ET" | 57 | 0 | a question cutoff lost its time |
| 3 | split before "Please" after "p.m.", take no meeting from a line about questions, never use an RSVP date | 59 | 0 | a due date was joined to the opening sentence |

Each fix was written while looking at the notice it fixes, so the tune score for keywords says little about new notices.

## one-prompt and agent (gpt-4o-mini, 3 runs, one prompt shared)

Counts add up 3 runs: 180 stated answers and 720 empty ones. `agent` / `one-prompt`.

| round | what changed | right of 180 stated | invented of 720 empty | tool calls (agent) | ledger total |
|---|---|---|---|---|---|
| 1 | the prompt as built | 132 / 132 | 85 / 43 | 732 | $0.35 |
| 2 | a due date must be in its quote and never comes from a meeting or opening; which words make a meeting yes, no or unclear; praise is not a license rule; tools only for a correction or repost; code: "10:00:00" is read as "10:00" | 143 / 147 | 34 / 41 | 0 | $0.44 |
| 3 | a conference call counts; a bid opening sentence gives nothing; a meeting keeps its time; a license quote must name what the bidder already holds | 155 / 153 | 25 / 24 | 6 | $0.55 |

Why each round: round 1 invented a due date on 45 agent answers, mostly from bid openings and meeting times, and called silent meetings "no" or "yes".
Round 2 still missed meetings, dropped their times and quoted praise as a license rule.

Stopped after 3 of 5 rounds. What is left (silent meetings read as yes or no, "experienced firms" read as a rule, a recommended bid opening read as a
meeting) is already forbidden in the prompt in plain words; more wording aimed at single tune notices would not carry to new ones.

Set before round 1: `parallel_tool_calls: false`. The current function calling page warns about strict mode and parallel calls only for some other
models; one call at a time costs a little and removes the question. One cheap call first showed the strict schema and strict tools are accepted together.
