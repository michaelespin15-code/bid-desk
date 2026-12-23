import type { Findings, Suggestion } from "./findings.ts";
import type { CompanyProfile } from "./profile.ts";

const NEW_YORK = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York", dateStyle: "short", timeStyle: "short",
});

export function suggest(findings: Findings, profile: CompanyProfile, now: Date): Suggestion {
  if (mustSkip(findings, profile, now)) return "skip";
  return needsAnswer(findings) ? "ask_city" : "bid";
}

function mustSkip({ dueAt, meeting, bondOrInsurance }: Findings, profile: CompanyProfile, now: Date) {
  if (dueAt && isPast(dueAt.at, now)) return true;
  if (bondOrInsurance && asksForBond(bondOrInsurance.quote) && !profile.canPostBond) return true;
  return meeting?.mandatory === "yes" && meeting.at !== null && isPast(meeting.at, now);
}

function needsAnswer({ dueAt, meeting, licenseOrExperience }: Findings) {
  const undatedMeeting = meeting?.mandatory === "yes" && meeting.at === null;
  return !dueAt || undatedMeeting || meeting?.mandatory === "unclear" || licenseOrExperience !== null;
}

// the field also covers insurance, which a company that cannot post a bond can still buy
const asksForBond = (quote: string) => /\bbond(s|ed|ing)?\b|\bbid security\b/i.test(quote);

// "at" is New York wall time; a date with no time is not past until the day after
export function isPast(at: string, now: Date) {
  const local = NEW_YORK.format(now).replace(" ", "T");
  return at < local.slice(0, at.length);
}
