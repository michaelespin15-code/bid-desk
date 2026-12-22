// Draws the 100 notices. Run once, before any notice was read; sample.json is frozen after that.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { toText } from "./scrub.mjs";

const SEED = 20261222;
const MIN_LENGTH = 300;
const CAPTURE = new URL("../captures/city-record-solicitations-2026-06-01-to-12-22.json", import.meta.url);

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(items, random) {
  const pile = [...items];
  for (let last = pile.length - 1; last > 0; last--) {
    const pick = Math.floor(random() * (last + 1));
    [pile[last], pile[pick]] = [pile[pick], pile[last]];
  }
  return pile;
}

// Newest first, so a repost wins over the notice it replaced; one notice per text and per contract number.
export function eligibleIds(rows) {
  const texts = new Set();
  const pins = new Set();
  const newestFirst = [...rows].sort((a, b) => b.request_id.localeCompare(a.request_id));
  const kept = newestFirst.filter((row) => {
    const text = toText(row);
    const pin = row.pin?.trim();
    if (text.length < MIN_LENGTH || texts.has(text) || (pin && pins.has(pin))) return false;
    texts.add(text);
    if (pin) pins.add(pin);
    return true;
  });
  return kept.map((row) => row.request_id).sort();
}

export function drawSample(rows) {
  const ids = shuffled(eligibleIds(rows), seededRandom(SEED)).slice(0, 100);
  return { seed: SEED, minLength: MIN_LENGTH, tune: ids.slice(0, 60), held: ids.slice(60) };
}

if (process.argv[1]?.endsWith("sample.mjs")) {
  const target = new URL("./sample.json", import.meta.url);
  if (existsSync(target)) throw new Error("sample.json is frozen");
  const rows = JSON.parse(readFileSync(CAPTURE, "utf8"));
  writeFileSync(target, JSON.stringify(drawSample(rows), null, 1) + "\n");
  console.log("eligible", eligibleIds(rows).length);
}
