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

async function score() {
  if (systems.some((s) => s !== "keywords") && !process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");
  const paid = () => ({
    model: openAiModel(new OpenAI({ maxRetries: 0 })),
    ledger: openLedger(process.env.BID_DESK_LEDGER),
  });
  if (systems.includes("keywords")) await runSystem(dir, "keywords", keywordsRunner, ids, 1, inputs);
  if (systems.includes("one-prompt")) {
    const { model, ledger } = paid();
    await runSystem(dir, "one-prompt", onePromptRunner(model, ledger), ids, runs, inputs);
  }
  if (systems.includes("agent")) {
    const { model, ledger } = paid();
    try { process.loadEnvFile(join(repo, ".env")); } catch { /* CI sets them */ }
    const database = await scoringDatabase("bid_desk_score", inputs.notices.values(), runs);
    const runner: Runner = agentRunner(model, ledger, database.companies);
    await runSystem(dir, "agent", runner, ids, runs, inputs).finally(database.close);
  }
  console.log(writeSummary(dir, set, systems, inputs));
  if (process.env.BID_DESK_LEDGER) console.log(`ledger total: $${openLedger(process.env.BID_DESK_LEDGER).totalUsd().toFixed(4)}`);
}
