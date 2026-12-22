import { isQuoted, type Findings } from "@bid-desk/shared";

export interface Dropped { field: string; reason: "quote not in notice" | "bad date" | "malformed"; value: unknown }

// the model's reply cannot be used at all; asking again would pay for the same answer
export class BadReply extends Error {}

const FIELDS = ["dueAt", "meeting", "questionsDueAt", "bondOrInsurance", "licenseOrExperience"] as const;
const DATED = new Set<string>(["dueAt", "questionsDueAt"]);

const text = { type: "string" };
const textOrNull = { type: ["string", "null"] };
const orNull = (properties: Record<string, object>) => ({
  anyOf: [{ type: "null" }, {
    type: "object", additionalProperties: false, required: Object.keys(properties), properties,
  }],
});

export const ANSWER_SCHEMA = {
  type: "object", additionalProperties: false, required: [...FIELDS],
  properties: {
    dueAt: orNull({ at: text, quote: text }),
    meeting: orNull({ mandatory: { type: "string", enum: ["yes", "no", "unclear"] }, at: textOrNull, quote: text }),
    questionsDueAt: orNull({ at: text, quote: text }),
    bondOrInsurance: orNull({ quote: text }),
    licenseOrExperience: orNull({ quote: text }),
  },
};

// Postgres can store neither a NUL nor half of a surrogate pair, and models sometimes write them
export function storable<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_key, part) =>
    typeof part === "string" ? part.replaceAll("\0", "\uFFFD").toWellFormed() : part)) as T;
}

export function parseAnswer(answer: string | null): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(answer ?? "");
  } catch {
    throw new BadReply("the reply is not JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new BadReply("the reply is not an object");
  }
  return withoutSeconds(storable(parsed as Record<string, unknown>));
}

// "10:00:00" is the same time as "10:00", which is how times are kept
function withoutSeconds(answer: Record<string, unknown>) {
  for (const claim of Object.values(answer)) {
    const dated = claim as { at?: unknown } | null;
    if (typeof dated?.at === "string") dated.at = dated.at.replace(/(T\d\d:\d\d):00$/, "$1");
  }
  return answer;
}

// "2026-02-30" looks right and is not a day
export function isRealDate(value: unknown): value is string {
  const match = typeof value === "string" && /^(\d{4}-\d{2}-\d{2})(T([01]\d|2[0-3]):[0-5]\d)?$/.exec(value);
  if (!match) return false;
  const day = new Date(`${match[1]}T00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(match[1]!);
}

type Claim = { quote?: unknown; at?: unknown; mandatory?: unknown };

function whyNot(field: string, claim: Claim, noticeText: string): Dropped["reason"] | null {
  if (typeof claim !== "object" || typeof claim.quote !== "string") return "malformed";
  if (field === "meeting" && !["yes", "no", "unclear"].includes(claim.mandatory as string)) return "malformed";
  if (!isQuoted(claim.quote, noticeText)) return "quote not in notice";
  return DATED.has(field) && !isRealDate(claim.at) ? "bad date" : null;
}

export function check(answer: Record<string, unknown>, noticeText: string) {
  const findings: Record<string, unknown> = {};
  const dropped: Dropped[] = [];
  for (const field of FIELDS) {
    const claim = (answer[field] ?? null) as Claim | null;
    const reason = claim && whyNot(field, claim, noticeText);
    if (reason) dropped.push({ field, reason, value: claim });
    findings[field] = claim && !reason ? { ...claim } : null;
  }
  // a meeting with an unreadable date is still a meeting: only the date goes
  const meeting = findings.meeting as { at: unknown } | null;
  if (meeting && meeting.at !== null && !isRealDate(meeting.at)) {
    dropped.push({ field: "meeting.at", reason: "bad date", value: meeting.at });
    meeting.at = null;
  }
  return { findings: findings as unknown as Findings, dropped };
}
