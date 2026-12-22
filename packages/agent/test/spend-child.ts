import { existsSync } from "node:fs";
import { openLedger } from "../src/spend.ts";

const [path, go] = process.argv.slice(2) as [string, string];
const ledger = openLedger(path, 1);
console.log("ready");
while (!existsSync(go)) await new Promise((r) => setTimeout(r, 5));
let taken = 0;
for (let i = 0; i < 150; i++) {
  try {
    // one cent each, so a dollar has room for exactly 100
    ledger.reserve(10_000_000);
    taken++;
  } catch { /* refused */ }
}
console.log(`taken ${taken}`);
