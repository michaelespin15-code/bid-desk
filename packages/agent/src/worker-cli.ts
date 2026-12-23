import { closePool, requiredEnv } from "@bid-desk/db";
import OpenAI from "openai";
import { openAiModel } from "./model.ts";
import { openLedger } from "./spend.ts";
import { startWorker } from "./worker.ts";

try { process.loadEnvFile(); } catch { /* the variables may already be set, as in CI */ }

// without a key nothing can be read; stopping cleanly leaves the rest of the app running
if (!process.env.OPENAI_API_KEY) console.log("no OPENAI_API_KEY, so new readings are off and the worker stops");
else await work();

async function work() {
  // refuses to start without a ledger, so no call can be made uncounted
  const ledger = openLedger(process.env.BID_DESK_LEDGER);
  const model = openAiModel(new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0, timeout: 60_000 }));
  const worker = await startWorker({ model, ledger, agentUrl: requiredEnv("DATABASE_AGENT_URL") });
  console.log(`worker ready, ${ledger.totalUsd().toFixed(4)} dollars counted so far`);

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, async () => {
      await worker.stop();
      await closePool();
    });
  }
}
