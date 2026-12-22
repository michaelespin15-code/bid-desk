import { isPast, type Findings, type Suggestion } from "@bid-desk/shared";
import { formatAt } from "./time.ts";

export type Field = keyof Findings;
export type ReviewStatus = "pending" | "approved" | "corrected";
export interface RunState { status: "queued" | "running" | "waiting" | "done" | "failed"; error: string | null }
export type Standing = "unread" | "queued" | "reading" | "failed" | "ready" | "decided";
interface Call { findings: Findings; suggestion: Suggestion }

export const FIELDS: Field[] = ["dueAt", "meeting", "questionsDueAt", "bondOrInsurance", "licenseOrExperience"];
export const FIELD_NAMES: Record<Field, string> = {
  dueAt: "Due date",
  meeting: "Meeting",
  questionsDueAt: "Questions",
  bondOrInsurance: "Bond or insurance",
  licenseOrExperience: "License or experience",
};
export const CALLS: Record<Suggestion, string> = { bid: "Bid", skip: "Skip", ask_city: "Ask the city" };
export const STANDINGS: Record<Standing, string> = {
  unread: "Not read yet",
  queued: "Waiting in line",
  reading: "Reading",
  failed: "Reading failed",
  ready: "Ready for you",
  decided: "Decided",
};

const ATTEND = {
  yes: "you must attend",
  no: "optional",
  unclear: "the notice does not say if you must attend",
};

export function describeFinding(field: Field, findings: Findings, now = new Date()): string {
  if (!findings[field]) return `${FIELD_NAMES[field]}: none in the notice`;
  const { dueAt, meeting, questionsDueAt } = findings;
  if (field === "dueAt") return `Due ${formatAt(dueAt!.at, now)}`;
  if (field === "questionsDueAt") return `Questions: send by ${formatAt(questionsDueAt!.at, now)}`;
  if (field === "bondOrInsurance") return "Bond or insurance: you must provide it";
  if (field === "licenseOrExperience") return "License or experience: there is a minimum";
  const when = meeting!.at ? formatAt(meeting!.at, now) : "no time given";
  return `Meeting: ${ATTEND[meeting!.mandatory]}, ${when}`;
}

export function standing(run: RunState | null, review: ReviewStatus | null): Standing {
  if (review) return review === "pending" ? "ready" : "decided";
  if (!run || run.status === "waiting" || run.status === "done") return "unread";
  return run.status === "running" ? "reading" : run.status;
}

// a stored suggestion was right when it was made; time may have passed it since
export function lateNote(findings: Findings, suggestion: Suggestion, cityDue: string | null, now: Date) {
  if (suggestion === "skip") return null;
  const due = findings.dueAt?.at ?? cityDue;
  if (due && isPast(due, now)) return `The due time has passed: ${formatAt(due, now)}.`;
  const { meeting } = findings;
  if (meeting?.mandatory === "yes" && meeting.at && isPast(meeting.at, now)) {
    return `The required meeting is over: ${formatAt(meeting.at, now)}.`;
  }
  return null;
}

export function changes(before: Call, after: Call, now = new Date()): string[] {
  const lines = FIELDS.flatMap((field) => {
    const was = describeFinding(field, before.findings, now);
    const is = describeFinding(field, after.findings, now);
    if (was !== is) return [`${was}, changed to ${is}`];
    const quote = after.findings[field]?.quote;
    return quote === before.findings[field]?.quote ? [] : [`${is}, now quoting "${quote}"`];
  });
  if (before.suggestion === after.suggestion) return lines;
  return [...lines, `Call: ${CALLS[before.suggestion]}, changed to ${CALLS[after.suggestion]}`];
}
