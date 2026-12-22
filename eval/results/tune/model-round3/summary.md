# tune (60 notices)

## keywords (60 notices, 1 run; counts add up the runs)

| field | stated | right | missed | wrong | time differs | other sentence | quote not in notice | not stated | invented |
|---|---|---|---|---|---|---|---|---|---|
| dueAt | 13 | 13 | 0 | 0 | 0 | 0 | 0 | 47 | 0 |
| meeting | 26 | 25 | 0 | 1 | 0 | 0 | 0 | 34 | 0 |
| questionsDueAt | 12 | 12 | 0 | 0 | 0 | 0 | 0 | 48 | 0 |
| bondOrInsurance | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 58 | 0 |
| licenseOrExperience | 7 | 7 | 0 | 0 | 0 | 0 | 0 | 53 | 0 |

- stated answers got right: 59 of 60 (98%, 95% interval 95% to 100%)
- empty answers where something was invented: 0 of 240 (0%, 95% interval 0% to 0%)
- mandatory meetings reported as mandatory: 2 of 2; called mandatory when the key does not: 0
- meetings found by both: mandatory-or-not wrong 0 of 26, date wrong 1, date time differs 0
- notices with nothing to find: something was invented on 0 of 26 (0 answers)
- answers whose quote is not in the notice: 0
- found due date against the official field (not fully independent: the key's opening-time rule was changed after looking at it): of 13, same 11, same day other or no time 0, other day 2
- suggestion (as of the posting date, no bond) same as from the key's answers: 60 of 60
- 60 notice runs, 0 failed; $0.0000; 0.0 s per notice; tool calls 0, on 0 notice runs

## one-prompt (60 notices, 3 runs; counts add up the runs)

| field | stated | right | missed | wrong | time differs | other sentence | quote not in notice | not stated | invented |
|---|---|---|---|---|---|---|---|---|---|
| dueAt | 39 | 36 | 3 | 0 | 0 | 0 | 0 | 141 | 0 |
| meeting | 78 | 63 | 5 | 10 | 0 | 0 | 0 | 102 | 4 |
| questionsDueAt | 36 | 36 | 0 | 0 | 0 | 0 | 0 | 144 | 1 |
| bondOrInsurance | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 174 | 1 |
| licenseOrExperience | 21 | 12 | 3 | 0 | 0 | 6 | 0 | 159 | 18 |

- stated answers got right: 153 of 180 (85%, 95% interval 74% to 94%)
- empty answers where something was invented: 24 of 720 (3%, 95% interval 1% to 6%)
- mandatory meetings reported as mandatory: 6 of 6; called mandatory when the key does not: 4
- meetings found by both: mandatory-or-not wrong 10 of 73, date wrong 3, date time differs 0
- notices with nothing to find: something was invented on 11 of 78 (11 answers)
- answers whose quote is not in the notice: 5
- found due date against the official field (not fully independent: the key's opening-time rule was changed after looking at it): of 36, same 33, same day other or no time 0, other day 3
- suggestion (as of the posting date, no bond) same as from the key's answers: 169 of 180
- notices whose marks differed between runs: 8 of 60
- 180 notice runs, 0 failed; $0.0474; 2.1 s per notice; tool calls 0, on 0 notice runs

## agent (60 notices, 3 runs; counts add up the runs)

| field | stated | right | missed | wrong | time differs | other sentence | quote not in notice | not stated | invented |
|---|---|---|---|---|---|---|---|---|---|
| dueAt | 39 | 36 | 3 | 0 | 0 | 0 | 0 | 141 | 0 |
| meeting | 78 | 65 | 3 | 10 | 0 | 0 | 0 | 102 | 7 |
| questionsDueAt | 36 | 36 | 0 | 0 | 0 | 0 | 0 | 144 | 2 |
| bondOrInsurance | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 174 | 2 |
| licenseOrExperience | 21 | 12 | 3 | 0 | 0 | 6 | 0 | 159 | 14 |

- stated answers got right: 155 of 180 (86%, 95% interval 75% to 95%)
- empty answers where something was invented: 25 of 720 (3%, 95% interval 2% to 6%)
- mandatory meetings reported as mandatory: 6 of 6; called mandatory when the key does not: 5
- meetings found by both: mandatory-or-not wrong 9 of 75, date wrong 4, date time differs 0
- notices with nothing to find: something was invented on 12 of 78 (12 answers)
- answers whose quote is not in the notice: 0
- dropped by the check, licenseOrExperience: 5 (the key has an answer there for 0, none or a wrong value for 5)
- dropped by the check, meeting: 1 (the key has an answer there for 0, none or a wrong value for 1)
- found due date against the official field (not fully independent: the key's opening-time rule was changed after looking at it): of 36, same 33, same day other or no time 0, other day 3
- suggestion (as of the posting date, no bond) same as from the key's answers: 175 of 180
- notices whose marks differed between runs: 7 of 60
- 180 notice runs, 0 failed; $0.0543; 2.3 s per notice; tool calls 6, on 1 notice runs

## Other sentences quoted for a stated bond or license (not counted as right)

- one-prompt 20260717002 licenseOrExperience: "the length of time your firm has been in existence and performing the services required under this RFP;"
- one-prompt 20261209030 licenseOrExperience: "Whether your firm is pre-qualified with the SCA."
- one-prompt 20260717002 licenseOrExperience: "the length of time your firm has been in existence and performing the services required under this RFP; prior projects; firms you ve partnered with; and the value of the portion your firm worked on."
- one-prompt 20261209030 licenseOrExperience: "To request information regarding the RFP: Please E-MAIL [email] and [email] for any inquiry regarding this RFP."
- one-prompt 20260717002 licenseOrExperience: "Whether your firm is pre-qualified with the SCA."
- agent 20260717002 licenseOrExperience: "Whether your firm is pre-qualified with the SCA."
- agent 20261209030 licenseOrExperience: "Whether your firm is pre-qualified with the SCA."
- agent 20261209030 licenseOrExperience: "To request information regarding the RFP: Please E-MAIL [email] and [email] for any inquiry regarding this RFP."
- agent 20260717002 licenseOrExperience: "the length of time your firm has been in existence and performing the services required under this RFP; prior projects; firms you ve partnered with; and the value of the portion your firm worked on."
