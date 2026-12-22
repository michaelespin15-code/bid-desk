import { describe, expect, it } from "vitest";
import { suggest, type CompanyProfile, type Findings } from "../src/index.ts";

// 2026-08-20 12:00 in New York
const now = new Date("2026-08-20T16:00:00Z");
const canBond: CompanyProfile = { trades: ["painting"], canPostBond: true, licenses: "" };
const cannotBond: CompanyProfile = { ...canBond, canPostBond: false };

const open: Findings = {
  dueAt: { at: "2026-09-01T14:00", quote: "due September 1" },
  meeting: null,
  questionsDueAt: null,
  bondOrInsurance: null,
  licenseOrExperience: null,
};
const due = (at: string) => ({ ...open, dueAt: { at, quote: "due" } });
const meeting = (mandatory: "yes" | "no" | "unclear", at: string | null) => ({
  ...open,
  meeting: { mandatory, at, quote: "pre-bid conference" },
});

describe("suggest", () => {
  it("bids when nothing stands in the way", () => {
    expect(suggest(open, canBond, now)).toBe("bid");
  });

  it("skips once the due time has passed in New York", () => {
    expect(suggest(due("2026-08-20T11:59"), canBond, now)).toBe("skip");
    expect(suggest(due("2026-08-20T12:01"), canBond, now)).toBe("bid");
  });

  it("keeps a date with no time open until that day ends", () => {
    expect(suggest(due("2026-08-20"), canBond, now)).toBe("bid");
    expect(suggest(due("2026-08-19"), canBond, now)).toBe("skip");
  });

  it("skips a bond the company cannot post", () => {
    const bonded = { ...open, bondOrInsurance: { quote: "A bid bond of 10% is required" } };
    expect(suggest(bonded, cannotBond, now)).toBe("skip");
    expect(suggest(bonded, canBond, now)).toBe("bid");
  });

  it("does not skip over insurance alone for a company that cannot post a bond", () => {
    const insured = { ...open, bondOrInsurance: { quote: "Vendors must carry liability insurance" } };
    expect(suggest(insured, cannotBond, now)).toBe("bid");
  });

  it("skips a mandatory meeting that already happened, not an optional one", () => {
    expect(suggest(meeting("yes", "2026-08-10T10:00"), canBond, now)).toBe("skip");
    expect(suggest(meeting("yes", "2026-08-25T10:00"), canBond, now)).toBe("bid");
    expect(suggest(meeting("no", "2026-08-10T10:00"), canBond, now)).toBe("bid");
  });

  it("asks the city when something is unclear, limited or missing", () => {
    expect(suggest(meeting("unclear", null), canBond, now)).toBe("ask_city");
    expect(suggest({ ...open, licenseOrExperience: { quote: "3 years" } }, canBond, now)).toBe("ask_city");
    expect(suggest({ ...open, dueAt: null }, canBond, now)).toBe("ask_city");
  });

  it("asks for the date of a mandatory meeting that has none", () => {
    expect(suggest(meeting("yes", null), canBond, now)).toBe("ask_city");
    expect(suggest(meeting("no", null), canBond, now)).toBe("bid");
  });

  it("prefers skip over ask_city", () => {
    const both = { ...due("2026-08-01"), licenseOrExperience: { quote: "3 years" } };
    expect(suggest(both, canBond, now)).toBe("skip");
  });
});
