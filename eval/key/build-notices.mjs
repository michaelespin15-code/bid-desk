// Turns the raw capture into notices.json. Contact fields never leave this step.
import { readFileSync, writeFileSync } from "node:fs";
import { personNames, scrub, toText } from "./scrub.mjs";

const CAPTURE = new URL("../captures/city-record-solicitations-2026-06-01-to-12-22.json", import.meta.url);

export function toNotice(row, otherNames) {
  return {
    request_id: row.request_id,
    agency: row.agency_name,
    title: scrub(row.short_title.replace(/[\s\u0000-\u001f]+/g, " ").trim(), row, otherNames),
    category: row.category_description,
    method: row.selection_method_description,
    pin: row.pin?.trim() ?? null,
    startDate: row.start_date.slice(0, 10),
    officialDueAt: row.due_date.slice(0, 16),
    text: scrub(toText(row), row, otherNames),
  };
}

export function buildNotices(rows) {
  const otherNames = [...new Set(rows.flatMap((row) => personNames(row.contact_name)))];
  const seen = new Set();
  return [...rows]
    .sort((a, b) => b.request_id.localeCompare(a.request_id))
    .map((row) => toNotice(row, otherNames))
    .filter(({ text }) => !text || (!seen.has(text) && seen.add(text)))
    .reverse();
}

if (process.argv[1]?.endsWith("build-notices.mjs")) {
  const notices = buildNotices(JSON.parse(readFileSync(CAPTURE, "utf8")));
  writeFileSync(new URL("./notices.json", import.meta.url), JSON.stringify(notices, null, 1) + "\n");
  console.log("notices", notices.length);
}
