// A rules reader with no model, tuned on the tune notices only. It follows eval/key/RULES.md as far as patterns can.
import type { Answer, Findings } from "../../packages/shared/src/index.ts";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = `(?:${MONTHS.join("|")}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\.?`;
const DATE = new RegExp(
  `(?<iso>\\b\\d{4}-\\d{2}-\\d{2}\\b)|(?<slash>\\b\\d{1,2}/\\d{1,2}/(?:\\d{4}|\\d{2})\\b)`
  + `|\\b(?<month>${MONTH})\\s+(?<day>\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(?<year>\\d{4}))?`, "i");
const TIME = /\b(?<hour>\d{1,2})(?::(?<minute>\d{2})(?::\d{2})?)?\s*(?<half>[ap])\.?\s?m\b|\b(?<h24>[01]?\d|2[0-3]):(?<m24>\d{2})\b|\b(?<noon>noon)\b/i;

const pad = (n: number) => String(n).padStart(2, "0");

function dayOf(match: RegExpExecArray, postedOn: string): string {
  const { iso, slash, month, day, year } = match.groups!;
  if (iso) return iso;
  if (slash) {
    const [m, d, y] = slash.split("/").map(Number) as [number, number, number];
    return `${y < 100 ? 2000 + y : y}-${pad(m)}-${pad(d)}`;
  }
  const monthNumber = MONTHS.findIndex((name) => name.startsWith(month!.slice(0, 3).toLowerCase())) + 1;
  const rest = `${pad(monthNumber)}-${pad(Number(day))}`;
  if (year) return `${year}-${rest}`;
  // no year written: the first such date after the notice was posted
  const posted = Number(postedOn.slice(0, 4));
  return `${rest >= postedOn.slice(5, 10) ? posted : posted + 1}-${rest}`;
}

function timeOf(text: string): string | null {
  const match = TIME.exec(text);
  if (!match) return null;
  const { hour, minute, half, h24, m24, noon } = match.groups!;
  if (noon) return "12:00";
  if (h24) return `${pad(Number(h24))}:${m24}`;
  const hours = (Number(hour) % 12) + (half!.toLowerCase() === "p" ? 12 : 0);
  return `${pad(hours)}:${minute ?? "00"}`;
}

// the first date in the passage, with the time written nearest after it, or else just before it
export function dateIn(passage: string, postedOn: string): string | null {
  const match = DATE.exec(passage);
  if (!match) return null;
  const after = passage.slice(match.index + match[0].length, match.index + match[0].length + 80);
  const before = passage.slice(Math.max(match.index - 60, 0), match.index);
  const time = timeOf(after) ?? timeOf(before);
  return `${dayOf(match, postedOn)}${time ? `T${time}` : ""}`;
}

// sentences, not split inside "p.m." or before a lower-case word
const sentences = (text: string) => text.split("\n")
  .flatMap((line) => line.split(/(?<=[.!?])(?<!\b[apAP]\.[mM]\.)\s+(?=[A-Z"(•-])|(?<=\b[apAP]\.[mM]\.)\s+(?=(?:Please|The|All|Questions)\b)/))
  .map((s) => s.trim()).filter(Boolean);

const DUE = /\b(?:due(?! diligence| to\b)|deadline|must be (?:received|submitted)|submitted no later|submit (?:your )?(?:proposals?|bids?|responses?)\b[^.]*(?:\bby\b|no later than)|proposals by|no later than[^.]*PASSPort|response to RFx[^.]*no later|contact the SCA by|received by)\b/i;
const QUESTION = /\bquestions?\b|\bclarifications?\b|\binquiries\b/i;
const NOT_THE_DUE = /question|clarification|inquir|answers?\b|bid opening|RSVP|conference|does not constitute|M\/?WBE|upload/i;
const CUTOFF = /\bby\b|no later than|until|deadline|due|on or before|close of business/i;

function datedSentence(lines: string[], postedOn: string, wanted: (line: string) => boolean) {
  for (const [index, line] of lines.entries()) {
    if (!wanted(line)) continue;
    // a heading such as "BID DUE DATE" has its date on the next line
    const next = lines[index + 1] ?? "";
    const passage = DATE.test(line) || line.length > 80 || /bid opening/i.test(next) ? line : `${line}\n${next}`;
    const at = dateIn(passage, postedOn);
    if (at) return { at, quote: passage };
  }
  return null;
}

const MEETING = /pre-?\s?(?:bid|proposal|solicitation|submission)\b[^.]{0,60}?(?:conference|meeting|call|location)|site (?:visit|tour|walk)|information(?:al)? session|proposers?'? conference|bidders?'? conference/i;
const NONE_HELD = /\bRSVP\b|\bhosted\b|\b(?:no|not be)\b[^.]{0,40}(?:conference|meeting|site visit|session)|(?:conference|meeting)s? will not be/i;
const OPTIONAL = /non-?\s?mandatory|not mandatory|optional|recommended|encouraged|mandatory:\s*no/i;
const REQUIRED = /\bmandatory\b|\bmust attend\b|attendance is required|only bidders who attend/i;

function mandatoryIn(passage: string): Answer {
  if (OPTIONAL.test(passage)) return "no";
  return REQUIRED.test(passage) ? "yes" : "unclear";
}

const RANK: Record<Answer, number> = { yes: 2, unclear: 1, no: 0 };

// each line that names a meeting, with what follows it, since the date is often a line or two down
function meetingIn(lines: string[], postedOn: string): Findings["meeting"] {
  const found = lines.flatMap((line, index) => {
    if (!MEETING.test(line) || NONE_HELD.test(line)) return [];
    const window = lines.slice(index, index + 3);
    const reach = window.findIndex((l, i) => !/\bRSVP\b/.test(l) && dateIn(window.slice(0, i + 1).join("\n"), postedOn) !== null);
    const quote = window.slice(0, reach < 0 ? 1 : reach + 1).join("\n");
    if (/\bhosted\b/i.test(quote) || /\bquestions?\b/i.test(line)) return [];
    // the date to reply by is not the date of the meeting
    const at = dateIn(window.slice(0, reach + 1).filter((l) => !/\bRSVP\b/.test(l)).join("\n"), postedOn);
    return [{ mandatory: mandatoryIn(quote), at, quote }];
  });
  // a required meeting wins, then one with a date, then the one that says more about attendance
  found.sort((a, b) => Number(b.mandatory === "yes") - Number(a.mandatory === "yes")
    || Number(!a.at) - Number(!b.at) || RANK[b.mandatory] - RANK[a.mandatory]);
  return found[0] ?? null;
}

const BOND = /\b(?:bid|performance|payment|surety) bond|bid security|bid deposit|\bbond(?:s|ing)? (?:is|are|will be|may be) required|adequately insured|must (?:carry|maintain|provide|have)[^.]{0,60}insurance|insurance[^.]{0,40}(?:is|are|may be) required/i;
const NO_BOND = /\bno (?:bid )?(?:security|bond)|not required/i;
const LICENSE = /must (?:be|hold|have|possess)[^.]{0,60}(?:licensed|license|registered|certified|certification|pre-?qualified)|(?:is|are) pre-?qualified by|pre-?qualified by the|must pre-?qualify|fully licensed|trade licenses|minimum (?:of )?[^.]{0,30}years|at least [^.]{0,20}years|eligibility[^.]{0,40}(?:subject to|minimum qualification)|able to demonstrate[^.]{0,40}experience/i;

const quoteOf = (quote: string | undefined) => (quote ? { quote } : null);

export function keywordFindings(text: string, postedOn: string | null): Findings {
  const posted = postedOn ?? "2026-01-01";
  const lines = sentences(text);
  return {
    dueAt: datedSentence(lines, posted, (l) => DUE.test(l) && !NOT_THE_DUE.test(l)),
    meeting: meetingIn(lines, posted),
    questionsDueAt: datedSentence(lines, posted, (l) => QUESTION.test(l) && CUTOFF.test(l) && !/answers? (?:to [^.]{0,30})?will/i.test(l)),
    bondOrInsurance: quoteOf(lines.find((l) => BOND.test(l) && !NO_BOND.test(l))),
    licenseOrExperience: quoteOf(lines.find((l) => LICENSE.test(l))),
  };
}
