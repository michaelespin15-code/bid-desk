// Checks key.json: every quote is word for word in the scrubbed text and every date is a real one. It decides no answer.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FIELDS = ["dueAt", "meeting", "questionsDueAt", "bondOrInsurance", "licenseOrExperience"];
const DATE = /^\d{4}-\d{2}-\d{2}(?:T([01]\d|2[0-3]):[0-5]\d)?$/;

function isRealDate(value) {
  if (!DATE.test(value)) return false;
  const day = value.slice(0, 10);
  return new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
}

export function problemsIn(findings, text) {
  const problems = [];
  if (Object.keys(findings).join() !== FIELDS.join()) problems.push("fields");
  for (const field of FIELDS) {
    const finding = findings[field];
    if (finding === null) continue;
    if (!finding?.quote || !text.includes(finding.quote)) problems.push(`${field}: quote not in text`);
    if ("at" in (finding ?? {}) && !(field === "meeting" && finding.at === null) && !isRealDate(finding.at)) problems.push(`${field}: bad date`);
    if ((field === "dueAt" || field === "questionsDueAt") && !finding.at) problems.push(`${field}: no date`);
    if (field === "meeting" && (!["yes", "no", "unclear"].includes(finding.mandatory) || !("at" in finding))) problems.push("meeting: shape");
  }
  return problems;
}

const load = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const texts = new Map(load("./notices.json").map(({ request_id, text }) => [request_id, text]));
  const { tune, held } = load("./sample.json");
  const key = load("./key.json");
  const bad = Object.entries(key).flatMap(([id, findings]) => problemsIn(findings, texts.get(id)).map((problem) => `${id} ${problem}`));
  const missing = [...tune, ...held].filter((id) => !key[id]);
  bad.forEach((line) => console.log(line));
  console.log(`${Object.keys(key).length} answered, ${missing.length} missing, ${bad.length} problems`);
  process.exitCode = bad.length ? 1 : 0;
}
