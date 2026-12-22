// Writes counts.md from key.json and sample.json.
import { readFileSync, writeFileSync } from "node:fs";
const load = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const key = load("./key.json");
const { tune, held } = load("./sample.json");
const LINES = [
  ["due date stated", (f) => f.dueAt],
  ["due date: null", (f) => !f.dueAt],
  ["meeting: yes (mandatory)", (f) => f.meeting?.mandatory === "yes"],
  ["meeting: no (optional)", (f) => f.meeting?.mandatory === "no"],
  ["meeting: unclear", (f) => f.meeting?.mandatory === "unclear"],
  ["meeting: null", (f) => !f.meeting],
  ["meeting offered, no date given", (f) => f.meeting && !f.meeting.at],
  ["question cutoff stated", (f) => f.questionsDueAt],
  ["question cutoff: null", (f) => !f.questionsDueAt],
  ["bond or insurance stated", (f) => f.bondOrInsurance],
  ["bond or insurance: null", (f) => !f.bondOrInsurance],
  ["license or experience stated", (f) => f.licenseOrExperience],
  ["license or experience: null", (f) => !f.licenseOrExperience],
  ["all five null", (f) => Object.values(f).every((finding) => finding === null)],
];
const count = (ids, test) => ids.filter((id) => test(key[id])).length;
const table = LINES.map(([name, test]) => `| ${name} | ${count(tune, test)} | ${count(held, test)} | ${count([...tune, ...held], test)} |`);
const page = ["# Counts", "", "Made by `node counts.mjs` from key.json.", "", `| answer | tune (${tune.length}) | held (${held.length}) | all |`, "|---|---|---|---|", ...table, ""].join("\n");
writeFileSync(new URL("./counts.md", import.meta.url), page);
console.log(page);
