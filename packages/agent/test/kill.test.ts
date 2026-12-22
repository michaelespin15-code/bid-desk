import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, expect, it } from "vitest";
import { connect, freshDatabase } from "../../../test-support/database.ts";
import { closePool, createRunQueue, getRun, RUN_QUEUE, startRun } from "../../db/src/index.ts";
import { openLedger } from "../src/spend.ts";
import { addCompany, addNotice, eventually, newLedgerPath } from "./setup.ts";

const running: ChildProcess[] = [];
afterAll(async () => {
  for (const child of running) child.kill("SIGKILL");
  await closePool();
});

it("resumes from the checkpoint when the worker is killed between two model calls", async () => {
  const urls = await freshDatabase("bid_desk_kill_test");
  const ledger = newLedgerPath();
  const calls = `${ledger}.calls`;
  const made = () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : []);
  const startProcess = (more: Record<string, string>) => {
    const script = fileURLToPath(new URL("./fake-worker.ts", import.meta.url));
    const child = spawn(process.execPath, [script], {
      stdio: ["ignore", "inherit", "inherit"],
      env: {
        ...process.env, DATABASE_URL: urls.appUrl, DATABASE_AGENT_URL: urls.agentUrl,
        CALLS_FILE: calls, LEDGER: ledger, ...more,
      },
    });
    running.push(child);
    return child;
  };

  const companyId = await addCompany(urls.authUrl);
  await addNotice("kill-1", "Some work for the city.");
  const runId = (await startRun(companyId, "kill-1"))!;
  const queue = createRunQueue(urls.appUrl, { supervise: false });
  await queue.start();
  await queue.send(RUN_QUEUE, { companyId, noticeId: "kill-1", runId });
  await queue.stop();

  const first = startProcess({ HANG_ON_SECOND: "1" });
  // a cold process takes over 10 s to load on a busy machine
  await eventually(async () => made(), (lines) => lines.length === 2, 90);
  const exited = new Promise((resolve) => first.once("exit", resolve));
  first.kill("SIGKILL");
  await exited;
  expect((await getRun(companyId, runId))!.status).toBe("running");

  // rather than wait 30 s for the missed heartbeats, date the last one back
  const admin = await connect(urls.adminUrl);
  await admin.query("update pgboss.job set heartbeat_on = now() - interval '1 hour' where state = 'active'");
  await admin.end();

  startProcess({});
  await eventually(async () => (await getRun(companyId, runId))!.status, (s) => s === "waiting", 90);
  expect(made()).toEqual(["first of 1", "second of 3", "second of 3"]);
  expect(await getRun(companyId, runId)).toMatchObject({ inputTokens: 2000, toolCalls: [{ name: "findRelated" }] });
  // the call that was cut off stays counted at its worst case
  expect(openLedger(ledger).totalUsd()).toBeGreaterThan(0.0012);
}, 200000);
