import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { SYSTEM_PROMPT, TOOLS } from "../src/index.ts";

const key = (name: string) => JSON.parse(readFileSync(new URL(`../../../eval/key/${name}`, import.meta.url), "utf8"));

it("carries no held notice's id or answer quote into the prompt", () => {
  const { held } = key("sample.json") as { held: string[] };
  const answers = key("key.json") as Record<string, Record<string, { quote: string } | null>>;
  const prompt = `${SYSTEM_PROMPT} ${JSON.stringify(TOOLS)}`.replace(/\s+/g, " ");
  expect(held).toHaveLength(40);
  for (const id of held) {
    expect(prompt).not.toContain(id);
    for (const claim of Object.values(answers[id]!)) {
      const quote = claim?.quote.replace(/\s+/g, " ") ?? "";
      if (quote.length > 40) expect(prompt).not.toContain(quote.slice(0, 41));
    }
  }
});
