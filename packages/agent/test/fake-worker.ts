// a real worker process for the kill test, with a model that notes each call in a file
import { appendFileSync } from "node:fs";
import { openLedger, startWorker } from "../src/index.ts";
import { answer, askTools, fakeModel, toolReplies } from "./fake-model.ts";

const { CALLS_FILE, HANG_ON_SECOND, LEDGER, DATABASE_AGENT_URL } = process.env;

const { model } = fakeModel((request) => {
  const second = toolReplies(request) > 0;
  // how many messages it was sent shows whether it carried on or started over
  appendFileSync(CALLS_FILE!, `${second ? "second" : "first"} of ${request.messages.length}\n`);
  if (!second) return askTools(["findRelated", { pin: "none" }]);
  return HANG_ON_SECOND ? new Promise<never>(() => {}) : answer();
});

await startWorker({
  model, ledger: openLedger(LEDGER), agentUrl: DATABASE_AGENT_URL!, pollSeconds: 0.5, idleSeconds: 3600,
  queue: { superviseIntervalSeconds: 1, monitorIntervalSeconds: 1 },
});
