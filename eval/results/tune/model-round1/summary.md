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
| dueAt | 39 | 39 | 0 | 0 | 0 | 0 | 0 | 141 | 19 |
| meeting | 78 | 40 | 0 | 35 | 3 | 0 | 0 | 102 | 3 |
| questionsDueAt | 36 | 35 | 1 | 0 | 0 | 0 | 0 | 144 | 8 |
| bondOrInsurance | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 174 | 2 |
| licenseOrExperience | 21 | 12 | 4 | 0 | 0 | 4 | 1 | 159 | 11 |

- stated answers got right: 132 of 180 (73%, 95% interval 61% to 83%)
- empty answers where something was invented: 43 of 720 (6%, 95% interval 3% to 9%)
- mandatory meetings reported as mandatory: 6 of 6; called mandatory when the key does not: 7
- meetings found by both: mandatory-or-not wrong 24 of 78, date wrong 15, date time differs 3
- notices with nothing to find: something was invented on 14 of 78 (18 answers)
- answers whose quote is not in the notice: 13
- found due date against the official field (not fully independent: the key's opening-time rule was changed after looking at it): of 58, same 35, same day other or no time 1, other day 22
- suggestion (as of the posting date, no bond) same as from the key's answers: 153 of 180
- notices whose marks differed between runs: 19 of 60
- 180 notice runs, 0 failed; $0.0409; 2.4 s per notice; tool calls 0, on 0 notice runs

## agent (60 notices, 3 runs; counts add up the runs)

| field | stated | right | missed | wrong | time differs | other sentence | quote not in notice | not stated | invented |
|---|---|---|---|---|---|---|---|---|---|
| dueAt | 39 | 38 | 1 | 0 | 0 | 0 | 0 | 141 | 45 |
| meeting | 78 | 39 | 1 | 35 | 3 | 0 | 0 | 102 | 3 |
| questionsDueAt | 36 | 35 | 1 | 0 | 0 | 0 | 0 | 144 | 10 |
| bondOrInsurance | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 174 | 3 |
| licenseOrExperience | 21 | 14 | 3 | 0 | 0 | 4 | 0 | 159 | 24 |

- stated answers got right: 132 of 180 (73%, 95% interval 61% to 83%)
- empty answers where something was invented: 85 of 720 (12%, 95% interval 9% to 15%)
- mandatory meetings reported as mandatory: 6 of 6; called mandatory when the key does not: 16
- meetings found by both: mandatory-or-not wrong 24 of 77, date wrong 21, date time differs 3
- notices with nothing to find: something was invented on 41 of 78 (50 answers)
- answers whose quote is not in the notice: 0
- dropped by the check, dueAt: 9 (the key has an answer there for 1, none or a wrong value for 8)
- dropped by the check, meeting.at: 7
- dropped by the check, questionsDueAt: 1 (the key has an answer there for 1, none or a wrong value for 0)
- dropped by the check, meeting: 1 (the key has an answer there for 1, none or a wrong value for 0)
- found due date against the official field (not fully independent: the key's opening-time rule was changed after looking at it): of 83, same 35, same day other or no time 6, other day 42
- suggestion (as of the posting date, no bond) same as from the key's answers: 129 of 180
- notices whose marks differed between runs: 24 of 60
- 180 notice runs, 0 failed; $0.3095; 9.0 s per notice; tool calls 732, on 122 notice runs

## Other sentences quoted for a stated bond or license (not counted as right)

- one-prompt 20260717002 licenseOrExperience: "To assist you with your request, the following is a brief summary of services that will be required: General Information/Brief Summary: The firm selected under this RFP will provide the SCA with services in connection with all aspects of environmental work in construction, including but not limited to; asbestos, lead, mold and PCBs remediation; due diligence associated with site acquisitions/leases (Phase I and Phase II); potable water testing and evaluation; indoor air quality studies; petroleum storage tank and remediation services; and design services associated with various engineering controls for environmental concerns."
- one-prompt 20261209030 licenseOrExperience: "To request information regarding the RFP: Please E-MAIL [email] and [email] for any inquiry regarding this RFP."
- one-prompt 20261209030 licenseOrExperience: "Whether your firm is pre-qualified with the SCA."
- agent 20260717002 licenseOrExperience: "To assist you with your request, the following is a brief summary of services that will be required: General Information/Brief Summary: The firm selected under this RFP will provide the SCA with services in connection with all aspects of environmental work in construction, including but not limited to; asbestos, lead, mold and PCBs remediation; due diligence associated with site acquisitions/leases (Phase I and Phase II); potable water testing and evaluation; indoor air quality studies; petroleum storage tank and remediation services; and design services associated with various engineering controls for environmental concerns."
- agent 20261209030 licenseOrExperience: "To request information regarding the RFP: Please E-MAIL [email] and [email] for any inquiry regarding this RFP."
- agent 20261209030 licenseOrExperience: "Whether your firm is pre-qualified with the SCA."
