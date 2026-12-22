# Rules for the answer key

The key says what the scrubbed notice text says. It does not use the title, the official due date field, or knowledge of how the agency usually works.
A language model read each of the 100 notices in full and wrote each answer, before any agent or baseline was run. No person has checked it yet.
Scripts only checked that quotes are word for word and dates are real. After the first pass, a word list pulled up sentences in fields left `null` for a second look; it changed nothing.

## All fields
1. `null` means the notice does not say. "See PASSPort" or "as set forth in the IFB" is `null`. Example: 20261215004, questions.
2. A quote is copied exactly, typos and scrub marks included. It may run over a line break when the proof does. Example: 20260902028, meeting.
3. Dates are New York local time. No time in the notice, or only "close of business" or "COB", gives a date alone. Example: 20260702003, questions, `2026-07-30`.
4. No year in the notice: take the first such date after the posting date. Examples: 20260923029 and 20260924021, meetings.
5. Text is taken at its word even when it looks out of date. Example: 20260625052, a conference in January 2025 in a notice posted July 2026.

## dueAt
6. The last moment to send in what the notice asks for: a bid, a proposal, an answer to a request for information, or a request to take part. Example: 20261209030.
7. **A bid opening time alone is not a due date: `null`.** Openings are often later than the due time. Example: 20260702003 is due August 13 and opens August 14.
   This rule was changed. The first pass used the opening as the due date when nothing else was stated. Comparing with the official field
   afterwards showed that was wrong in 7 of 9 notices, three of them by exactly one hour, which would make a bidder late. All 9 were redone to `null`,
   including the 2 where the opening matched. They are listed in hard.md. No other answer was changed because of the official field.
8. "Extended automatically for seven days" with no date is `null`. Example: 20261020018.

## meeting
9. Counts: a pre-bid, pre-proposal or pre-solicitation meeting, an information session, a site visit. Does not count: a bid opening, even a "recommended" one. Example: 20261106019, `null`.
10. `yes` only when the notice says so. Example: 20260902028, "Only bidders who attend the mandatory pre-bid meeting will be allowed to bid."
11. `no`: "non-mandatory", "optional", "recommended", "strongly recommended", "Mandatory: no" (printed in the source as "Mandatory: noDate/Time"). Example: 20261130017.
12. `unclear`: offered, and nothing says whether it is required. "You are invited" is `unclear`. Example: 20260714018.
13. Several dates for the same meeting: the first. Example: 20260902028. The others are in hard.md and should also be accepted.
14. Several different meetings: the most binding answer wins (`yes`, then `unclear`, then `no`), with that meeting's date. Example: 20260923029, a recommended call and a site visit with nothing said.
15. A notice that says no conference will be held is `null`, even if it lists past ones. Example: 20261020018.

## questionsDueAt
16. The last moment to send questions about the work. Later cutoffs for upload help do not count. Example: 20260616061.
17. The answer release date is not the cutoff. "Prior to Question Deadline" with no date is `null`. Example: 20260615066.

## bondOrInsurance
18. The bidder must provide it, with the bid or on winning. Example: 20260529004. "No Bid Security Required" is `null`. Example: 20260721001.
19. Insurance as the thing being bought, or named in a loan program, is `null`. Examples: 20260319023, 20260722006.
20. "May be required" is quoted, because a bidder who ignores it can lose. Example: 20261208017.

## licenseOrExperience
21. Counts: a stated license, registration, certification, prequalification or experience that decides who may bid or win. Example: 20261208017, three years.
    State labor registration and city prequalified lists count. Examples: 20261020018, 20261007001.
22. Praise words do not count: "qualified vendors", "experienced firms". Example: 20261215004. Naming the kind of firm does not count: "law firms". Example: 20261019001.
23. How proposals will be judged does not count. Example: 20260722006.
24. Saying only that minimums are listed elsewhere does not count. Example: 20261123002. Saying that eligibility depends on them does. Example: 20261013013.
25. M/WBE participation goals, project labor agreements, payroll filing and Section 3 plans do not count: they are duties, not something the bidder must already hold.
26. When two sentences qualify, the key quotes one. Other good sentences are in hard.md.

## Sample
Drawn by `sample.mjs` with seed 20261222 from 430 notices of 300 characters or more, before any was read. One notice per text and per contract number, newest kept,
so a repost cannot sit in both halves. Agencies reuse wording: 8 of the 40 held notices share 70 percent or more of their five-word runs with a tune notice, 1 shares 90 percent.
