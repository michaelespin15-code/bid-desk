import { suggest, type Findings } from "../../packages/shared/src/index.ts";
import type { Accept, KeyNotice } from "./data.ts";
import { FIELDS, gradeNotice, type Field, type Grade, type Mark } from "./grade.ts";
import type { Saved } from "./systems.ts";

export interface Scored { id: string; run: number; saved: Saved; grade: Grade }
export interface Inputs {
  key: Record<string, Findings>; notices: Map<string, KeyNotice>; accept: Accept;
}

const NOTHING: Findings = {
  dueAt: null, meeting: null, questionsDueAt: null, bondOrInsurance: null, licenseOrExperience: null,
};
// a company with no bond, so a bond rule changes the answer
const PROFILE = { trades: [], canPostBond: false, licenses: "" };
const RESAMPLES = 2000;

export function scoreSaved(saved: Saved[], inputs: Inputs): Scored[] {
  return saved.map((one) => ({
    id: one.id, run: one.run, saved: one,
    grade: gradeNotice(one.id, inputs.key[one.id]!, one.findings ?? NOTHING,
      inputs.notices.get(one.id)!.text, inputs.accept),
  }));
}

const count = <T>(items: T[], is: (item: T) => boolean) => items.filter(is).length;

export function fieldCounts(scored: Scored[], field: Field) {
  const grades = scored.map((s) => s.grade[field]);
  const marks = (mark: Mark) => count(grades, (g) => g.mark === mark);
  return {
    stated: count(grades, (g) => !["none", "invented"].includes(g.mark)),
    right: marks("right"), missed: marks("miss"), wrong: marks("wrong"), time: marks("time"),
    other: marks("other"), unquotedOnly: marks("unquoted"),
    notStated: marks("none") + marks("invented"), invented: marks("invented"),
  };
}

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// 95 percent interval of a ratio, resampling whole notices so a notice's runs stay together
export function interval(perNotice: [number, number][]): [number, number] | null {
  const random = seeded(20261222);
  const rates: number[] = [];
  for (let i = 0; i < RESAMPLES; i++) {
    let top = 0;
    let bottom = 0;
    for (let n = 0; n < perNotice.length; n++) {
      const [t, b] = perNotice[Math.floor(random() * perNotice.length)]!;
      top += t;
      bottom += b;
    }
    if (bottom) rates.push(top / bottom);
  }
  if (!rates.length) return null;
  rates.sort((a, b) => a - b);
  return [rates[Math.floor(rates.length * 0.025)]!, rates[Math.ceil(rates.length * 0.975) - 1]!];
}

const percent = (x: number) => `${Math.round(x * 100)}%`;

function rateLine(label: string, scored: Scored[], tally: (grade: Grade) => [number, number]) {
  const byNotice = new Map<string, [number, number]>();
  for (const { id, grade } of scored) {
    const [top, bottom] = tally(grade);
    const sum = byNotice.get(id) ?? [0, 0];
    byNotice.set(id, [sum[0] + top, sum[1] + bottom]);
  }
  const all = [...byNotice.values()];
  const top = all.reduce((sum, [t]) => sum + t, 0);
  const bottom = all.reduce((sum, [, b]) => sum + b, 0);
  const range = interval(all);
  if (!bottom || !range) return `- ${label}: ${top} of ${bottom}`;
  return `- ${label}: ${top} of ${bottom} (${percent(top / bottom)}, 95% interval ${percent(range[0])} to ${percent(range[1])})`;
}

const stated = (grade: Grade) => FIELDS.filter((f) => !["none", "invented"].includes(grade[f].mark));
const unstated = (grade: Grade) => FIELDS.filter((f) => ["none", "invented"].includes(grade[f].mark));

function overallLines(scored: Scored[]) {
  return [
    rateLine("stated answers got right", scored,
      (g) => [count(stated(g), (f) => g[f].mark === "right"), stated(g).length]),
    rateLine("empty answers where something was invented", scored,
      (g) => [count(unstated(g), (f) => g[f].mark === "invented"), unstated(g).length]),
  ];
}

function fieldTable(scored: Scored[]) {
  const rows = FIELDS.map((field) => {
    const c = fieldCounts(scored, field);
    return `| ${field} | ${c.stated} | ${c.right} | ${c.missed} | ${c.wrong} | ${c.time} | ${c.other} | ${c.unquotedOnly} | ${c.notStated} | ${c.invented} |`;
  });
  return [
    "| field | stated | right | missed | wrong | time differs | other sentence | quote not in notice | not stated | invented |",
    "|---|---|---|---|---|---|---|---|---|---|",
    ...rows,
  ];
}

function meetingLines(scored: Scored[], inputs: Inputs) {
  const both = scored.filter((s) => s.grade.meeting.mandatoryWrong !== undefined);
  const mandatory = scored.filter((s) => inputs.key[s.id]!.meeting?.mandatory === "yes");
  const foundYes = count(mandatory, (s) => s.saved.findings?.meeting?.mandatory === "yes");
  const falseYes = count(scored, (s) =>
    s.saved.findings?.meeting?.mandatory === "yes" && inputs.key[s.id]!.meeting?.mandatory !== "yes");
  return [
    `- mandatory meetings reported as mandatory: ${foundYes} of ${mandatory.length}; called mandatory when the key does not: ${falseYes}`,
    `- meetings found by both: mandatory-or-not wrong ${count(both, (s) => !!s.grade.meeting.mandatoryWrong)} of ${both.length}, `
    + `date wrong ${count(both, (s) => s.grade.meeting.dateMark === "wrong")}, date time differs ${count(both, (s) => s.grade.meeting.dateMark === "time")}`,
  ];
}

function emptyNoticeLine(scored: Scored[], inputs: Inputs) {
  const empty = scored.filter((s) => FIELDS.every((f) => inputs.key[s.id]![f] === null));
  const invented = empty.filter((s) => FIELDS.some((f) => s.grade[f].mark === "invented"));
  const fields = empty.reduce((sum, s) => sum + count([...FIELDS], (f) => s.grade[f].mark === "invented"), 0);
  return `- notices with nothing to find: something was invented on ${invented.length} of ${empty.length} (${fields} answers)`;
}

// the official field is not an independent check: rule 7 of the key was changed after comparing with it
function officialLine(scored: Scored[], inputs: Inputs) {
  const pairs = scored.flatMap((s) => {
    const official = inputs.notices.get(s.id)!.officialDueAt;
    const found = s.saved.findings?.dueAt?.at;
    return official && found ? [{ official: official.slice(0, 16), found }] : [];
  });
  const same = count(pairs, (p) => p.found === p.official);
  const sameDay = count(pairs, (p) => p.found !== p.official && p.found.slice(0, 10) === p.official.slice(0, 10));
  return `- found due date against the official field (not fully independent: the key's opening-time rule was changed after looking at it): `
    + `of ${pairs.length}, same ${same}, same day other or no time ${sameDay}, other day ${pairs.length - same - sameDay}`;
}

function suggestionLine(scored: Scored[], inputs: Inputs) {
  const agree = count(scored, (s) => {
    const posted = new Date(`${inputs.notices.get(s.id)!.startDate}T12:00:00Z`);
    return suggest(s.saved.findings ?? NOTHING, PROFILE, posted) === suggest(inputs.key[s.id]!, PROFILE, posted);
  });
  return `- suggestion (as of the posting date, no bond) same as from the key's answers: ${agree} of ${scored.length}`;
}

// what the quote check bought or cost: each dropped claim graded as if it had been kept
function checkLines(scored: Scored[], inputs: Inputs) {
  const per = new Map<string, { dropped: number; right: number; bad: number }>();
  for (const { id, saved } of scored) {
    for (const { field, value } of saved.dropped) {
      const tally = per.get(field) ?? { dropped: 0, right: 0, bad: 0 };
      per.set(field, tally);
      tally.dropped++;
      if (!(FIELDS as readonly string[]).includes(field)) continue;
      const kept = { ...NOTHING, [field]: value } as Findings;
      const mark = gradeNotice(id, inputs.key[id]!, kept, inputs.notices.get(id)!.text, inputs.accept)[field as Field].mark;
      if (["right", "time", "other", "unquoted"].includes(mark) && inputs.key[id]![field as Field]) tally.right++;
      else tally.bad++;
    }
  }
  if (!per.size) return ["- dropped by the check: none"];
  return [...per].map(([field, t]) =>
    `- dropped by the check, ${field}: ${t.dropped}`
    + (t.right + t.bad ? ` (the key has an answer there for ${t.right}, none or a wrong value for ${t.bad})` : ""));
}

function costLine(scored: Scored[]) {
  const sum = (read: (s: Saved) => number) => scored.reduce((total, s) => total + read(s.saved), 0);
  const calls = sum((s) => s.toolCalls.length);
  return `- ${scored.length} notice runs, ${count(scored, (s) => !!s.saved.error)} failed; $${sum((s) => s.costUsd).toFixed(4)}; `
    + `${(sum((s) => s.seconds) / Math.max(scored.length, 1)).toFixed(1)} s per notice; `
    + `tool calls ${calls}, on ${count(scored, (s) => s.saved.toolCalls.length > 0)} notice runs`;
}

function unquotedLine(scored: Scored[]) {
  const claims = scored.reduce((sum, s) => sum + count([...FIELDS], (f) => s.grade[f].unquoted), 0);
  return `- answers whose quote is not in the notice: ${claims}`;
}

function variedLine(scored: Scored[]) {
  const seen = new Map<string, Set<string>>();
  for (const { id, grade } of scored) {
    seen.set(id, (seen.get(id) ?? new Set()).add(FIELDS.map((f) => grade[f].mark).join()));
  }
  return `- notices whose marks differed between runs: ${count([...seen.values()], (s) => s.size > 1)} of ${seen.size}`;
}

export function reportFor(system: string, saved: Saved[], inputs: Inputs): string {
  const scored = scoreSaved(saved, inputs);
  const runs = new Set(saved.map((s) => s.run)).size;
  return [
    `## ${system} (${new Set(saved.map((s) => s.id)).size} notices, ${runs} run${runs === 1 ? "" : "s"}; counts add up the runs)`,
    "",
    ...fieldTable(scored),
    "",
    ...overallLines(scored),
    ...meetingLines(scored, inputs),
    emptyNoticeLine(scored, inputs),
    unquotedLine(scored),
    ...(system === "agent" ? checkLines(scored, inputs) : []),
    officialLine(scored, inputs),
    suggestionLine(scored, inputs),
    ...(runs > 1 ? [variedLine(scored)] : []),
    costLine(scored),
    "",
  ].join("\n");
}

// every other sentence a system quoted for a stated bond or license, for a person to judge
export function otherSentences(system: string, saved: Saved[], inputs: Inputs): string[] {
  const lines = scoreSaved(saved, inputs).flatMap(({ id, grade, saved: one }) =>
    (["bondOrInsurance", "licenseOrExperience"] as const)
      .filter((field) => grade[field].mark === "other")
      .map((field) => `- ${system} ${id} ${field}: "${one.findings![field]!.quote.replace(/\s+/g, " ")}"`));
  return [...new Set(lines)];
}
