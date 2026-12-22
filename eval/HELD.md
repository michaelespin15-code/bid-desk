# The held run

40 notices, run once on 2026-12-22 from commit 45f4e58. Nothing was changed and scored again afterwards.
Full tables: `results/held/summary.md`. Model systems ran 3 times, so their counts add up 3 runs.

| system | stated facts right | invented where nothing is stated | dollars |
|---|---|---|---|
| keyword rules | 41 of 54 | 4 of 146 | 0 |
| one prompt | 153 of 162 | 9 of 438 | 0.035 |
| agent | 146 of 162 | 11 of 438 | 0.037 |

Mandatory meetings (only 4 in the set): keywords 4 of 4, one prompt 12 of 12, agent 12 of 12. None was called mandatory wrongly.

## What it says
- The plain prompt did best. The agent, which is the same prompt with tools and a quote check, did slightly worse: 1.5 points
  fewer right answers over all fields (95% interval 0.2 to 3.2, resampling notices).
- The quote check cost more than it caught here. It dropped 8 claims: 7 had the right date, with a sentence the model copied
  a little differently from the notice, and 1 had no date at all. Every quote the agent does show is really in the notice, which the plain prompt
  cannot say: 6 of its quotes were not word for word.
- The agent never used its tools on these notices.
- Keywords fell from 59 of 60 on the tuning notices to 41 of 54. Four of the due dates they reported do not exist in the key.

## Not a fair test of
- A looser quote check. The idea came from looking at these replies, so it needs new notices to be tested on.
- Bonds: only 2 of the 40 notices ask for one.

## What could have leaked
- While checking a file format, whoever wrote the prompts saw the opening of one held notice (20260319023). Without it: 40 of 53, 150 of 159, 143 of 159.
- `key/RULES.md`, which the prompts follow, names some held notices as examples.
- 8 held notices resemble a tuning notice. Without them: 35 of 48, 137 of 144, 129 of 144.
