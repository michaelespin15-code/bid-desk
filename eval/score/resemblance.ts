import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadNotices, loadSample } from "./data.ts";

const RUN = 5;
export const SHARE = 0.7;

function runs(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return new Set(words.slice(RUN - 1).map((_, i) => words.slice(i, i + RUN).join(" ")));
}

// five-word runs in common, out of all the runs in either notice, for a held notice's closest tune notice.
// This measure gives the counts RULES.md states: 8 at 0.7 or more, 1 at 0.9 or more
export function closestShares() {
  const notices = loadNotices();
  const { tune, held } = loadSample();
  const tuned = tune.map((id) => runs(notices.get(id)!.text));
  return new Map(held.map((id) => {
    const mine = runs(notices.get(id)!.text);
    return [id, Math.max(...tuned.map((other) => {
      const both = [...mine].filter((r) => other.has(r)).length;
      return both / (mine.size + other.size - both);
    }))];
  }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const shares = closestShares();
  const resembling = [...shares].filter(([, share]) => share >= SHARE).map(([id]) => id).sort();
  writeFileSync(new URL("../resembles.json", import.meta.url), `${JSON.stringify({ resembling }, null, 1)}\n`);
  console.log(`${resembling.length} share ${SHARE} or more, ${[...shares.values()].filter((s) => s >= 0.9).length} share 0.9 or more`);
}
