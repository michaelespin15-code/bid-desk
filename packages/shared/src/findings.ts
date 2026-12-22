export type Answer = "yes" | "no" | "unclear";
export interface Quoted { quote: string }                       // word for word from the scrubbed notice text
export interface Findings {
  dueAt: ({ at: string } & Quoted) | null;                      // New York local time, "2026-08-25T13:00"; date only if no time
  meeting: ({ mandatory: Answer; at: string | null } & Quoted) | null;   // pre-bid meeting, conference or site visit
  questionsDueAt: ({ at: string } & Quoted) | null;
  bondOrInsurance: Quoted | null;                               // bidder must provide one
  licenseOrExperience: Quoted | null;                           // a minimum the bidder must already meet
}
export type Suggestion = "bid" | "skip" | "ask_city";
