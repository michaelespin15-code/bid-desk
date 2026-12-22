# The answer key

- `notices.json`: 456 New York City contract notices from The City Record (NYC Open Data, dataset dg92-zbpx), posted since June 2026. Staff names, emails, phone numbers and meeting links are replaced by marks such as `[email]`.
- `sample.json`: the 100 notices drawn for the test, 60 to tune on and 40 held back.
- `key.json`: the answers. `RULES.md` says how each was decided, `hard.md` lists the ones a careful person could answer differently, `second-reader.md` reports a second reading.
- The key was written by a language model before any system was scored. No person has checked it yet.
- `build-notices.mjs` and `sample.mjs` made the first two files. They cannot run here, because the raw download has staff contact details and is not in this repo.

These files are frozen. A wrong answer is reported, not edited, once scoring has begun.
