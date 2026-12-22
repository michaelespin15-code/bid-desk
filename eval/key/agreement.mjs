// Compares two readers' answers. Usage: node agreement.mjs first.json second.json
import { readFileSync } from "node:fs";

const [first, second] = process.argv.slice(2, 4).map((path) => JSON.parse(readFileSync(path, "utf8")));

const readings = {
  dueAt: (f) => f.dueAt?.at ?? null,
  "meeting mandatory": (f) => f.meeting?.mandatory ?? null,
  "meeting date": (f) => f.meeting?.at ?? null,
  questionsDueAt: (f) => f.questionsDueAt?.at ?? null,
  bondOrInsurance: (f) => (f.bondOrInsurance ? "stated" : null),
  licenseOrExperience: (f) => (f.licenseOrExperience ? "stated" : null),
};

const kappa = (pairs) => {
  const values = [...new Set(pairs.flat())];
  const share = (side, value) => pairs.filter((pair) => pair[side] === value).length / pairs.length;
  const observed = pairs.filter(([a, b]) => a === b).length / pairs.length;
  const byChance = values.reduce((sum, value) => sum + share(0, value) * share(1, value), 0);
  return byChance === 1 ? null : (observed - byChance) / (1 - byChance);
};

const ids = Object.keys(second).sort();
for (const [field, read] of Object.entries(readings)) {
  const pairs = ids.map((id) => [read(first[id]), read(second[id])]);
  const differ = ids.filter((_, i) => pairs[i][0] !== pairs[i][1]);
  const stated = pairs.filter(([a, b]) => a !== null || b !== null);
  const bothSame = stated.filter(([a, b]) => a === b).length;
  console.log(`${field}: same on ${ids.length - differ.length} of ${ids.length}; where either found something, ${bothSame} of ${stated.length}; kappa ${kappa(pairs)?.toFixed(2)}`);
  for (const id of differ) console.log(`   ${id}  first=${read(first[id])}  second=${read(second[id])}`);
}
