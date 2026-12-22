import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadAccept, loadKey, loadNotices, loadResembling, loadSample, type SetName } from "./data.ts";
import { otherSentences, reportFor, type Inputs } from "./report.ts";
import type { Runner, Saved, SystemName } from "./systems.ts";

const AT_ONCE = 4;

export const loadInputs = (): Inputs => ({ key: loadKey(), notices: loadNotices(), accept: loadAccept() });

export const readSaved = (file: string): Saved[] =>
  existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];

async function fewAtOnce<T>(jobs: (() => Promise<T>)[], width: number) {
  let next = 0;
  let stopped = false;
  const worker = async () => {
    while (next < jobs.length && !stopped) {
      try {
        await jobs[next++]!();
      } catch (error) {
        stopped = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: width }, worker));
}

// each reply is saved as it arrives; what is already saved is not asked for again
export async function runSystem(
  dir: string, system: SystemName, runner: Runner, ids: string[], runs: number, inputs: Inputs,
) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${system}.jsonl`);
  const done = new Set(readSaved(file).map((s) => `${s.id} ${s.run}`));
  const jobs = Array.from({ length: runs }, (_, i) => i + 1).flatMap((run) => ids
    .filter((id) => !done.has(`${id} ${run}`))
    .map((id) => async () => {
      const saved = await runner(inputs.notices.get(id)!, run);
      appendFileSync(file, `${JSON.stringify(saved)}\n`);
    }));
  await fewAtOnce(jobs, AT_ONCE);
}

// computed from the saved replies alone, so it costs nothing to redo
export function writeSummary(dir: string, set: SetName, systems: readonly SystemName[], inputs: Inputs) {
  const resembling = new Set(loadResembling());
  const ids = loadSample()[set];
  const sections = [`# ${set} (${ids.length} notices)`, ""];
  const others: string[] = [];
  for (const system of systems) {
    const saved = readSaved(join(dir, `${system}.jsonl`));
    if (!saved.length) continue;
    sections.push(reportFor(system, saved, inputs));
    if (set === "held") {
      const apart = saved.filter((s) => !resembling.has(s.id));
      sections.push(`### Without the ${ids.filter((id) => resembling.has(id)).length} notices that resemble a tune notice`, "",
        reportFor(system, apart, inputs));
    }
    others.push(...otherSentences(system, saved, inputs));
  }
  if (others.length) sections.push("## Other sentences quoted for a stated bond or license (not counted as right)", "", ...others, "");
  const text = sections.join("\n");
  writeFileSync(join(dir, "summary.md"), text);
  return text;
}
