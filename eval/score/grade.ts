import { isQuoted, type Findings } from "../../packages/shared/src/index.ts";
import type { Accept } from "./data.ts";

export const FIELDS = ["dueAt", "meeting", "questionsDueAt", "bondOrInsurance", "licenseOrExperience"] as const;
export type Field = (typeof FIELDS)[number];

// none: nothing stated and nothing reported. time: the right day, with a time missing or added.
// other: stated, and the quote is a sentence of the notice that neither the key nor accept.json names.
export type Mark = "right" | "none" | "miss" | "invented" | "wrong" | "time" | "other" | "unquoted";

export interface FieldGrade {
  mark: Mark;
  // meeting only, when both say there is one
  mandatoryWrong?: boolean;
  dateMark?: "right" | "time" | "wrong";
  unquoted: boolean;
}
export type Grade = Record<Field, FieldGrade>;

type Claim = { quote?: unknown; at?: unknown; mandatory?: unknown };

const words = (quote: string) => quote.toLowerCase().split(/\s+/).filter(Boolean);
const SHARED_RUN = 6;

// the same sentence, cut a little differently: one inside the other, or six words in a row in common
export function sameSentence(first: string, second: string): boolean {
  const [a, b] = [words(first).join(" "), words(second).join(" ")];
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const list = a.split(" ");
  return list.some((_, i) => i + SHARED_RUN <= list.length && ` ${b} `.includes(` ${list.slice(i, i + SHARED_RUN).join(" ")} `));
}

export function dateMark(found: unknown, wanted: string[]): "right" | "time" | "wrong" {
  if (typeof found !== "string") return "wrong";
  if (wanted.includes(found)) return "right";
  const sameDayOneTimeless = (w: string) =>
    w.slice(0, 10) === found.slice(0, 10) && (w.length === 10) !== (found.length === 10);
  return wanted.some(sameDayOneTimeless) ? "time" : "wrong";
}

function meetingGrade(key: Claim, found: Claim, alternates: string[]): Omit<FieldGrade, "unquoted"> {
  const mandatoryWrong = key.mandatory !== found.mandatory;
  const wanted = [key.at as string | null, ...alternates];
  const date = key.at === null
    ? (found.at === null || alternates.includes(found.at as string) ? "right" : "wrong")
    : dateMark(found.at, wanted.filter((w): w is string => w !== null));
  return { mark: mandatoryWrong ? "wrong" : date, mandatoryWrong, dateMark: date };
}

function quoteGrade(key: Claim, found: Claim, fragments: string[], quoted: boolean): Mark {
  if (!quoted) return "unquoted";
  const accepted = [key.quote as string, ...fragments];
  return accepted.some((w) => sameSentence(found.quote as string, w)) ? "right" : "other";
}

export function gradeField(
  field: Field, id: string, key: Findings, found: Findings, text: string, accept: Accept,
): FieldGrade {
  const wanted = key[field] as Claim | null;
  const claim = found[field] as Claim | null;
  const unquoted = claim !== null && !(typeof claim.quote === "string" && isQuoted(claim.quote, text));
  const fragments = field === "licenseOrExperience" ? accept.licenseQuote[id] ?? [] : [];
  if (!wanted) {
    // where the key has nothing and another reader's quote is also accepted, reporting it invents nothing
    const allowed = !!claim && !unquoted && fragments.some((f) => sameSentence(claim.quote as string, f));
    return { mark: claim && !allowed ? "invented" : "none", unquoted };
  }
  if (!claim) return { mark: "miss", unquoted };
  if (field === "meeting") return { ...meetingGrade(wanted, claim, accept.meetingDate[id] ?? []), unquoted };
  if (field === "dueAt" || field === "questionsDueAt") {
    return { mark: dateMark(claim.at, [wanted.at as string]), unquoted };
  }
  return { mark: quoteGrade(wanted, claim, fragments, !unquoted), unquoted };
}

export function gradeNotice(id: string, key: Findings, found: Findings, text: string, accept: Accept): Grade {
  return Object.fromEntries(
    FIELDS.map((field) => [field, gradeField(field, id, key, found, text, accept)])) as Grade;
}
