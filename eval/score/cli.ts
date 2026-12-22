import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import OpenAI from "openai";
import { openAiModel } from "../../packages/agent/src/model.ts";
import { openLedger } from "../../packages/agent/src/spend.ts";
import { loadSample, type SetName } from "./data.ts";
import { scoringDatabase } from "./database.ts";
import { estimateUsd } from "./estimate.ts";
import { refuseHeld } from "./held-guard.ts";
import { loadInputs, runSystem, writeSummary } from "./run.ts";
import { agentRunner, keywordsRunner, onePromptRunner, SYSTEMS, type Runner, type SystemName } from "./systems.ts";

// --system all|keywords|one-prompt|agent --set tune|held --runs 3 --label round1
// --rescore: grade the saved replies only. --estimate: print the cost and stop. --frozen <commit>: held only
const { values } = parseArgs({
  options: {
    system: { type: "string", default: "all" }, set: { type: "string", default: "tune" },
    runs: { type: "string", default: "3" }, label: { type: "string", default: "" },
    rescore: { type: "boolean", default: false }, estimate: { type: "boolean", default: false },
    frozen: { type: "string" },
  },
});

const repo = fileURLToPath(new URL("../../", import.meta.url));
const set = values.set as SetName;
const runs = Number(values.runs);
if (set !== "tune" && set !== "held") throw new Error("--set is tune or held");
if (!Number.isInteger(runs) || runs < 1) throw new Error("--runs is a whole number");
if (values.system !== "all" && !SYSTEMS.includes(values.system as SystemName)) throw new Error("--system is not known");
const systems = values.system === "all" ? SYSTEMS : [values.system as SystemName];
const dir = join(repo, "eval/results", set, set === "tune" ? values.label : "");

const inputs = loadInputs();
const ids = loadSample()[set];

if (values.estimate) {
  const notices = ids.map((id) => inputs.notices.get(id)!);
  console.log(`estimate for ${set}, ${runs} runs, one-prompt and agent: $${estimateUsd(notices, runs).toFixed(3)}`);
} else if (values.rescore) {
  console.log(writeSummary(dir, set, systems, inputs));
} else {
  // all systems at once: after the first one the results exist, and a second command would be refused
  if (set === "held") {
    if (values.system !== "all") throw new Error("the held set runs every system in one command");
    refuseHeld(repo, values.frozen);
  }
  await score();
}

// everything that can be missing is looked for before the first system runs: a held run cannot be started again
async function score() {
  const paid = systems.filter((s) => s !== "keywords");
  if (paid.length && !process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");
  const ledger = paid.length ? openLedger(process.env.BID_DESK_LEDGER) : null;
  const model = paid.length ? openAiModel(new OpenAI({ maxRetries: 0 })) : null;
  const database = systems.includes("agent")
    ? await scoringDatabase("bid_desk_score", inputs.notices.values(), runs) : null;
  const runners: Record<SystemName, () => Runner> = {
    keywords: () => keywordsRunner,
    "one-prompt": () => onePromptRunner(model!, ledger!),
    agent: () => agentRunner(model!, ledger!, database!.companies),
  };
  try {
    for (const system of systems) {
      await runSystem(dir, system, runners[system](), ids, system === "keywords" ? 1 : runs, inputs);
    }
  } finally {
    await database?.close();
  }
  console.log(writeSummary(dir, set, systems, inputs));
  if (ledger) console.log(`ledger total: $${ledger.totalUsd().toFixed(4)}`);
}
