import { describe, expect, it } from "vitest";
import type { Findings } from "../../packages/shared/src/index.ts";
import { loadAccept, loadKey, loadNotices, loadResembling, loadSample, type KeyNotice } from "../score/data.ts";
import { gradeField, gradeNotice, type Field } from "../score/grade.ts";
import { fieldCounts, interval, reportFor, scoreSaved, type Inputs } from "../score/report.ts";
import { closestShares } from "../score/resemblance.ts";
import type { Saved } from "../score/systems.ts";

const TEXT = "Bids are due March 3, 2030 at 2:00 PM.\nA bid bond of 5 percent\nis required. "
  + "Due date: 03/03/2030 2:00 PM. A pre-bid meeting on March 1 at 10:00 AM is mandatory. Bidders must hold a master plumber license.";
const NONE: Findings = { dueAt: null, meeting: null, questionsDueAt: null, bondOrInsurance: null, licenseOrExperience: null };
const DUE = { at: "2030-03-03T14:00", quote: "Bids are due March 3, 2030 at 2:00 PM." };
const MEETING = { mandatory: "yes" as const, at: "2030-03-01T10:00", quote: "A pre-bid meeting on March 1 at 10:00 AM is mandatory." };
const BOND = { quote: "A bid bond of 5 percent is required." };
const LICENSE = { quote: "Bidders must hold a master plumber license." };
const FULL: Findings = { dueAt: DUE, meeting: MEETING, questionsDueAt: null, bondOrInsurance: BOND, licenseOrExperience: LICENSE };
const accept = { meetingDate: { a: ["2030-03-02T10:00"] }, licenseQuote: { a: ["must pre-qualify"] } };

const grade = (field: Field, found: Partial<Findings>, key: Findings = FULL, id = "a") =>
  gradeField(field, id, key, { ...NONE, ...found }, TEXT, accept);

describe("one answer against the key", () => {
  it("tells a miss from an invention and from nothing to find", () => {
    expect(grade("dueAt", {}).mark).toBe("miss");
    expect(grade("questionsDueAt", { questionsDueAt: DUE }).mark).toBe("invented");
    expect(grade("questionsDueAt", {}).mark).toBe("none");
  });

  it("marks another day or time wrong, and a missing or added time on the right day apart", () => {
    expect(grade("dueAt", { dueAt: { ...DUE, at: "2030-03-04T14:00" } }).mark).toBe("wrong");
    expect(grade("dueAt", { dueAt: { ...DUE, at: "2030-03-03T15:00" } }).mark).toBe("wrong");
    expect(grade("dueAt", { dueAt: { ...DUE, at: "2030-03-03" } }).mark).toBe("time");
    expect(grade("dueAt", { dueAt: DUE }, { ...FULL, dueAt: { ...DUE, at: "2030-03-03" } }).mark).toBe("time");
  });

  it("counts mandatory and date mistakes of a meeting separately", () => {
    expect(grade("meeting", { meeting: { ...MEETING, mandatory: "no" } }))
      .toMatchObject({ mark: "wrong", mandatoryWrong: true, dateMark: "right" });
    expect(grade("meeting", { meeting: { ...MEETING, at: null } }))
      .toMatchObject({ mark: "wrong", mandatoryWrong: false, dateMark: "wrong" });
    expect(grade("meeting", { meeting: { ...MEETING, at: "2030-03-02T10:00" } }).mark).toBe("right");
    const undated = { ...FULL, meeting: { ...MEETING, at: null } };
    expect(grade("meeting", { meeting: MEETING }, undated).dateMark).toBe("wrong");
  });

  it("takes the right date with a different good sentence as right", () => {
    const quote = "Due date: 03/03/2030 2:00 PM.";
    expect(grade("dueAt", { dueAt: { ...DUE, quote } })).toMatchObject({ mark: "right", unquoted: false });
  });

  it("takes a quote over a line break, cut differently, and sets another sentence apart", () => {
    expect(grade("bondOrInsurance", { bondOrInsurance: BOND }).mark).toBe("right");
    expect(grade("bondOrInsurance", { bondOrInsurance: { quote: "bid bond of 5 percent" } }).mark).toBe("right");
    expect(grade("licenseOrExperience", { licenseOrExperience: { quote: "Bids are due March 3, 2030" } }).mark).toBe("other");
  });

  it("does not count a quote that is not in the notice", () => {
    const made = { quote: "A surety bond is required." };
    expect(grade("bondOrInsurance", { bondOrInsurance: made })).toMatchObject({ mark: "unquoted", unquoted: true });
    expect(grade("dueAt", { dueAt: { ...DUE, quote: "due soon" } })).toMatchObject({ mark: "right", unquoted: true });
  });
});

describe("every other answer in accept.json", () => {
  const real = loadAccept();
  const key = loadKey();
  const notices = loadNotices();
  const dates = Object.entries(real.meetingDate).flatMap(([id, list]) => list.map((at) => [id, at] as const));
  const quotes = Object.entries(real.licenseQuote).flatMap(([id, list]) => list.map((quote) => [id, quote] as const));

  it.each(dates)("%s meeting on %s is right", (id, at) => {
    const found = { ...NONE, meeting: { ...key[id]!.meeting!, at } };
    expect(gradeNotice(id, key[id]!, found, notices.get(id)!.text, real).meeting.mark).toBe("right");
  });

  it.each(quotes)("%s license quoted as %s is not held against a system", (id, quote) => {
    expect(notices.get(id)!.text.replace(/\s+/g, " ")).toContain(quote);
    const found = { ...NONE, licenseOrExperience: { quote } };
    expect(gradeNotice(id, key[id]!, found, notices.get(id)!.text, real).licenseOrExperience.mark).toBe(key[id]!.licenseOrExperience ? "right" : "none");
  });

  it("has every value of the table", () => {
    expect([dates.length, quotes.length]).toEqual([9, 6]);
  });
});

// three made-up notices with known counts: one with everything, two with nothing
function madeUp() {
  const notice = (id: string, officialDueAt: string | null): KeyNotice => ({
    request_id: id, agency: "x", title: "x", category: null, method: null, pin: null,
    startDate: "2030-01-01", officialDueAt, text: TEXT,
  });
  const inputs: Inputs = {
    key: { a: FULL, b: NONE, c: NONE },
    notices: new Map([["a", notice("a", "2030-03-03T14:00:00.000")], ["b", notice("b", null)], ["c", notice("c", null)]]),
    accept,
  };
  const saved = (id: string, findings: Findings): Saved =>
    ({ id, run: 1, findings, replies: [], dropped: [], toolCalls: [], costUsd: 0.001, seconds: 1 });
  const all = [
    saved("a", { ...FULL, meeting: { ...MEETING, mandatory: "no" }, bondOrInsurance: null }),
    saved("b", { ...NONE, dueAt: DUE, meeting: MEETING }),
    saved("c", NONE),
  ];
  return { inputs, all };
}

describe("the totals", () => {
  const { inputs, all } = madeUp();

  it("adds up each field", () => {
    const scored = scoreSaved(all, inputs);
    expect(fieldCounts(scored, "dueAt")).toMatchObject({ stated: 1, right: 1, notStated: 2, invented: 1 });
    expect(fieldCounts(scored, "meeting")).toMatchObject({ stated: 1, right: 0, wrong: 1, invented: 1 });
    expect(fieldCounts(scored, "bondOrInsurance")).toMatchObject({ stated: 1, missed: 1, invented: 0 });
  });

  it("reports the raw counts the made-up answers were built to give", () => {
    const report = reportFor("one-prompt", all, inputs);
    expect(report).toContain("stated answers got right: 2 of 4");
    expect(report).toContain("empty answers where something was invented: 2 of 11");
    expect(report).toContain("mandatory meetings reported as mandatory: 0 of 1; called mandatory when the key does not: 1");
    expect(report).toContain("mandatory-or-not wrong 1 of 1");
    expect(report).toContain("something was invented on 1 of 2 (2 answers)");
    expect(report).toContain("not fully independent");
    expect(report).toContain("of 1, same 1, same day other or no time 0, other day 0");
  });

  it("grades what the check dropped", () => {
    const dropped = [{ field: "bondOrInsurance", reason: "quote not in notice" as const, value: { quote: "made up" } }];
    const report = reportFor("agent", [{ ...all[0]!, dropped }], inputs);
    expect(report).toContain("dropped by the check, bondOrInsurance: 1 (the key has an answer there for 1, none or a wrong value for 0)");
  });

  it("gives an interval that holds the rate, the same every time", () => {
    const pairs: [number, number][] = [[1, 1], [0, 1], [1, 1], [1, 1], [0, 1]];
    const [low, high] = interval(pairs)!;
    expect(low).toBeLessThanOrEqual(0.6);
    expect(high).toBeGreaterThanOrEqual(0.6);
    expect(interval(pairs)).toEqual([low, high]);
  });
});

describe("held notices that resemble a tune notice", () => {
  it("are the ones saved, and number what RULES.md says", () => {
    const shares = closestShares();
    const near = [...shares].filter(([, s]) => s >= 0.7).map(([id]) => id).sort();
    expect(near).toHaveLength(8);
    expect([...shares.values()].filter((s) => s >= 0.9)).toHaveLength(1);
    expect(loadResembling()).toEqual(near);
    expect(near.every((id) => loadSample().held.includes(id))).toBe(true);
  });
});
