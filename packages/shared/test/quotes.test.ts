import { expect, it } from "vitest";
import { unquotedFields, type Findings } from "../src/index.ts";

const text = "Attendance is\nmandatory for  all bidders.";
const quoting = (quote: string): Findings => ({
  dueAt: null, meeting: null, questionsDueAt: null, bondOrInsurance: null, licenseOrExperience: { quote },
});

it("accepts a quote that runs over a line break or a double space", () => {
  expect(unquotedFields(quoting("Attendance is mandatory for all bidders."), text)).toEqual([]);
  expect(unquotedFields(quoting("is\nmandatory for  all"), text)).toEqual([]);
});

it("refuses a changed, added or missing word, and an empty quote", () => {
  for (const quote of ["Attendance is required for all bidders.", "Attendance is not mandatory",
    "Attendance mandatory", "attendance is mandatory", "  "]) {
    expect(unquotedFields(quoting(quote), text), quote).toEqual(["licenseOrExperience"]);
  }
});
