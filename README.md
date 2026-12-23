# bid-desk

Can software read a New York City bidding notice and tell a small contractor what it must do and by when, without making anything up?

## The result
40 notices nobody tuned on, scored in one run. Model: gpt-4o-mini. Details in [eval/HELD.md](eval/HELD.md).

| system | stated facts right | invented where nothing is stated | repeats added up |
|---|---|---|---|
| one plain prompt | 153 of 162 | 9 of 438 | 3 |
| agent: same model, lookup tools, quote check | 146 of 162 | 11 of 438 | 3 |
| keyword rules, no model | 41 of 54 | 4 of 146 | 1 |

- **The plain prompt did best.** The agent was slightly worse, and keyword rules were behind on these notices.
- **Why the agent lost.** It drops any finding whose quote is not word for word in the notice. That check dropped 7 right dates, where the model had copied the sentence a little differently.
- **What the check buys.** Every quote the agent shows can be found in the notice. The plain prompt had 6 quotes that could not.
- **The agent did not use its tools** on any of the 40 notices.
- Only 2 of the notices ask for a bond (counted over repeats: plain prompt right 5 of 6, agent 4 of 6, keywords 1 of 2). Only 4 have a mandatory meeting (12 of 12, 12 of 12, 4 of 4). Too few for a percentage.

![A notice with its checklist: each finding has the sentence it came from, and Approve waits for a person](docs/ready.png)

*The page. The notice in this picture is made up.*

## How it works
```
City Record notice
  -> read         the model lists due date, meeting, question cutoff, bond, license, each with a quote
  -> quote check  plain code: a quote that is not in the notice is dropped and logged
  -> suggestion   plain code: bid, skip or ask the city, from the findings and the company profile
  -> waits        the review is saved, nothing is final
  -> decision     a signed-in person approves or corrects it, and the history keeps both
```
Nothing is final until a person approves or corrects it. That is the design, and the reason an error in the table above can be survived.

TypeScript, Fastify, Postgres with row-level security between companies, a pg-boss queue, a LangGraph graph with its state kept in Postgres, React. Model spending is capped at 5 dollars by a ledger that counts each call before it is made.

## Try it
```
docker compose up --build
```
Open http://127.0.0.1:3000 (that exact address: writes from any other are refused). Sign in as `owner@fences.example.com` with `local-demo-password`. You can open, correct and approve the made-up reviews without any key.

To have new notices read, set `OPENAI_API_KEY` before the same command. To put the 456 real notices in the list:
```
docker compose run --rm setup node packages/db/src/load-notices-cli.ts
```
`docker compose down -v` removes everything, the spend ledger included. For another port set `BID_DESK_PORT`. The passwords in `compose.yaml` are made up and for your own machine only.

## Develop and test
Needs Node 22.18 or later, Docker, and Chrome for the browser tests.
```
npm ci && npm run env && npm run db:up
npm run typecheck && npm run lint && npm test && npm run e2e
npm run migrate && npm run seed
npm start          # API on 3000
npm run web        # page on http://127.0.0.1:5173
npm run worker     # needs OPENAI_API_KEY and BID_DESK_LEDGER, a file outside the repo
```

## Check the score for free
```
npm run score -- --set held --rescore
```
This grades the saved replies again, with no key and no call, and rewrites `eval/results/held/summary.md` to the same bytes.

## How the numbers were measured
- **Notices:** [City Record Online](https://data.cityofnewyork.us/d/dg92-zbpx), through NYC Open Data. Staff names, emails, phone numbers and meeting links are replaced with marks.
- **Answer key:** a language model read each notice in full before the first run. A second pass, by the same model family, re-answered the 40 held notices and agreed on 239 of 240 answers (license or experience 39 of 40). **No person has checked the key yet.** The agreement shows the rules are clear, not that both readers are right. See [eval/key](eval/key/README.md).
- **Tuning** used the other 60 notices only ([eval/TUNING.md](eval/TUNING.md)). The prompts and keywords were frozen in a commit before the held run.

What could have leaked into the held set:
- The opening of one held notice (20260319023) was seen while the prompts were being written. Without it: keywords 40 of 53, plain prompt 150 of 159, agent 143 of 159.
- The labeling rules, which the prompts follow, name some held notices as examples.
- 8 held notices resemble a tuning notice. Without them: 35 of 48, 137 of 144, 129 of 144.

## Limits
- 40 notices, one run. The gap between the plain prompt and the agent is 7 answers out of 162.
- It reads the published notice only, not the bid documents it points to.
- A real quote can still be the wrong sentence, or be read wrongly. The check proves the words exist, nothing more.
- A looser quote check might keep the 7 dates. The idea came from these replies, so it needs new notices to be tested.
- It is a demo: no password reset, no email check, anyone can sign up, and it has only been run over plain http on one machine.
- The walls between companies stop a query that forgets its filter. They would not stop SQL injection.
- In development, a new reading with no worker running waits in line until one starts.
