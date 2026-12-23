import { describe, expect, it } from "vitest";
import { isQuoted, type Findings } from "../../shared/src/index.ts";
import { changes, describeFinding, lateNote, standing } from "../src/checklist.ts";
import { ApiError, problem } from "../src/api.ts";
import { quoteRange } from "../src/quote.ts";
import { formatAt, formatInstant } from "../src/time.ts";
import fixtures from "../../api/fixtures/sample.json" with { type: "json" };

const NONE: Findings = {
  dueAt: null, meeting: null, questionsDueAt: null, bondOrInsurance: null, licenseOrExperience: null,
};
const now = new Date("2030-03-03T20:30:00Z"); // 3:30 pm in New York

const lit = (quote: string, text: string) => {
  const range = quoteRange(quote, text);
  return range && text.slice(...range);
};

describe("lighting a quoted sentence", () => {
  it("finds it over a line break and doubled spaces", () => {
    const text = "Notes.\nA site  visit is\nmandatory. Thanks.";
    expect(lit("A site visit is mandatory.", text)).toBe("A site  visit is\nmandatory.");
  });

  it("treats brackets, dots and dollar signs as ordinary characters", () => {
    expect(lit("bond (10%) of $5.00?", "Post a bond (10%) of $5.00? Yes.")).toBe("bond (10%) of $5.00?");
    expect(lit("$5.00", "$5x00")).toBeNull();
  });

  it("agrees with the rule the server uses", () => {
    for (const notice of fixtures.notices) {
      for (const quote of [notice.text.slice(0, 40), "  ", "not in any notice", "due February"]) {
        expect(quoteRange(quote, notice.text) !== null).toBe(isQuoted(quote, notice.text));
      }
    }
  });
});

describe("times", () => {
  it("shows am or pm, and the year only when it is not this year", () => {
    expect(formatAt("2030-03-03T14:00", now)).toBe("March 3, 2:00 pm");
    expect(formatAt("2030-03-03T00:05", now)).toBe("March 3, 12:05 am");
    expect(formatAt("2030-03-03T12:00", now)).toBe("March 3, 12:00 pm");
    expect(formatAt("2031-01-09", now)).toBe("January 9, 2031");
  });

  it("shows when a decision was made in New York time", () => {
    expect(formatInstant("2030-03-03T20:30:00.000Z", now)).toBe("March 3, 3:30 pm");
  });
});

describe("checklist lines", () => {
  const say = (findings: Partial<Findings>, field: keyof Findings) =>
    describeFinding(field, { ...NONE, ...findings }, now);

  it("says in plain words whether a contractor has to show up", () => {
    const quote = "q";
    expect(say({ meeting: { mandatory: "yes", at: "2030-03-09T10:00", quote } }, "meeting"))
      .toBe("Meeting: you must attend, March 9, 10:00 am");
    expect(say({ meeting: { mandatory: "no", at: null, quote } }, "meeting"))
      .toBe("Meeting: optional, no time given");
    expect(say({ meeting: { mandatory: "unclear", at: null, quote } }, "meeting"))
      .toBe("Meeting: the notice does not say if you must attend, no time given");
    expect(say({}, "meeting")).toBe("Meeting: none in the notice");
    expect(say({ dueAt: { at: "2030-03-03T14:00", quote } }, "dueAt")).toBe("Due March 3, 2:00 pm");
    expect(say({}, "dueAt")).toBe("Due date: none in the notice");
  });
});

describe("where a notice stands", () => {
  it("reads the run only while there is no review", () => {
    expect(standing(null, null)).toBe("unread");
    expect(standing({ status: "queued", error: null }, null)).toBe("queued");
    expect(standing({ status: "running", error: null }, null)).toBe("reading");
    expect(standing({ status: "failed", error: "x" }, null)).toBe("failed");
    expect(standing({ status: "waiting", error: null }, "pending")).toBe("ready");
    expect(standing({ status: "failed", error: "x" }, "approved")).toBe("decided");
    expect(standing(null, "corrected")).toBe("decided");
  });
});

describe("a suggestion gone stale", () => {
  const dueAt = { at: "2030-03-03T14:00", quote: "q" };

  it("warns when the due time has passed and the suggestion is not skip", () => {
    expect(lateNote({ ...NONE, dueAt }, "bid", null, now)).toBe("The due time has passed: March 3, 2:00 pm.");
    expect(lateNote({ ...NONE, dueAt }, "skip", null, now)).toBeNull();
    expect(lateNote({ ...NONE, dueAt: { at: "2030-03-04", quote: "q" } }, "bid", null, now)).toBeNull();
  });

  it("falls back on the city's due date, and covers a required meeting that is over", () => {
    expect(lateNote(NONE, "ask_city", "2030-03-01T11:00", now)).toBe("The due time has passed: March 1, 11:00 am.");
    const meeting = { mandatory: "yes" as const, at: "2030-03-02T10:00", quote: "q" };
    expect(lateNote({ ...NONE, meeting }, "bid", "2030-04-01T11:00", now))
      .toBe("The required meeting is over: March 2, 10:00 am.");
  });
});

describe("history", () => {
  it("lists only what a decision changed", () => {
    const meeting = { mandatory: "no" as const, at: null, quote: "q" };
    const before = { findings: { ...NONE, meeting }, suggestion: "bid" as const };
    const after = { findings: { ...NONE, meeting: { ...meeting, mandatory: "yes" as const } }, suggestion: "skip" as const };
    expect(changes(before, after, now)).toEqual([
      "Meeting: optional, no time given, changed to Meeting: you must attend, no time given",
      "Call: Bid, changed to Skip",
    ]);
    expect(changes(before, before, now)).toEqual([]);
    const requoted = { findings: { ...NONE, meeting: { ...meeting, quote: "other" } }, suggestion: "bid" as const };
    expect(changes(before, requoted, now)).toEqual(['Meeting: optional, no time given, now quoting "other"']);
  });
});

describe("when the server has no key", () => {
  it("says a new reading needs one, not that the server broke", () => {
    expect(problem(new ApiError(503, { error: "key_needed" }))).toContain("needs an OpenAI key");
  });
});
