import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TOOLS } from "../../packages/agent/src/tools.ts";
import { SYSTEM_PROMPT } from "../../packages/agent/src/prompt.ts";
import { loadKey, loadSample } from "../score/data.ts";
import { ONE_PROMPT } from "../score/one-prompt.ts";

const oneSpaced = (text: string) => text.replace(/\s+/g, " ").toLowerCase();
const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

const texts = {
  "agent prompt": SYSTEM_PROMPT, "one prompt": ONE_PROMPT, tools: JSON.stringify(TOOLS),
  "prompt.ts": source("../../packages/agent/src/prompt.ts"),
  "one-prompt.ts": source("../score/one-prompt.ts"), "keywords.ts": source("../score/keywords.ts"),
};

describe.each(Object.entries(texts))("%s holds nothing of the held set", (_name, text) => {
  const { held } = loadSample();
  const key = loadKey();

  it("no held notice number", () => {
    expect(held.filter((id) => text.includes(id))).toEqual([]);
  });

  it("no held quote longer than 40 characters", () => {
    const quotes = held.flatMap((id) => Object.values(key[id]!).flatMap((f) => (f ? [oneSpaced(f.quote)] : [])));
    // any 41 characters in a row, so a quote cut short is found too
    const pieces = quotes.flatMap((q) => Array.from({ length: Math.max(q.length - 40, 0) }, (_, i) => q.slice(i, i + 41)));
    expect(pieces.filter((piece) => oneSpaced(text).includes(piece))).toEqual([]);
  });
});

describe("the plain prompt", () => {
  it("is the agent's prompt without its paragraph about tools", () => {
    expect(SYSTEM_PROMPT.startsWith(ONE_PROMPT)).toBe(true);
    expect(SYSTEM_PROMPT.slice(ONE_PROMPT.length)).toContain("tools");
    expect(ONE_PROMPT).not.toContain("tools, at most");
  });
});
