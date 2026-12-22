import { describe, expect, it } from "vitest";
import { isPast } from "../src/index.ts";

// 3:30 pm in New York on March 3
const now = new Date("2030-03-03T20:30:00Z");

describe("isPast", () => {
  it("reads the time as New York wall time", () => {
    expect(isPast("2030-03-03T15:00", now)).toBe(true);
    expect(isPast("2030-03-03T16:00", now)).toBe(false);
  });

  it("keeps a date with no time open until the day is over", () => {
    expect(isPast("2030-03-03", now)).toBe(false);
    expect(isPast("2030-03-02", now)).toBe(true);
  });
});
