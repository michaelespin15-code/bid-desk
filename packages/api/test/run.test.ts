import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { connect, freshDatabase } from "../../../test-support/database.ts";
import { openLedger, startWorker } from "../../agent/src/index.ts";
import { answer, fakeModel } from "../../agent/test/fake-model.ts";
import { addNotice, eventually, newLedgerPath } from "../../agent/test/setup.ts";
import { closePool, getRun, RESUME_QUEUE, RUN_QUEUE } from "../../db/src/index.ts";
import { buildApp } from "../src/app.ts";

const ORIGIN = "http://127.0.0.1:5173";
let urls: Awaited<ReturnType<typeof freshDatabase>>;
let app: FastifyInstance;
let cookie: string;
let companyId: string;

beforeAll(async () => {
  urls = await freshDatabase("bid_desk_run_test");
  app = await buildApp(settings());
  for (const id of ["run-1", "run-2", "run-3", "run-4"]) await addNotice(id, "Some work for the city.");
  const signUp = await app.inject({
    method: "POST", url: "/api/auth/sign-up/email", headers: { origin: ORIGIN },
    payload: { name: "Run Tester", email: "run@example.com", password: "a-long-test-password" },
  });
  cookie = signUp.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  companyId = (await post(app, "/api/company", { name: "Run Co" })).json().id;
});
afterAll(async () => {
  await app?.close();
  await closePool();
});

function settings() {
  return { databaseUrl: urls.authUrl, secret: "s".repeat(40), origin: ORIGIN };
}

function post(to: FastifyInstance, url: string, payload: object = {}) {
  return to.inject({ method: "POST", url, payload, headers: { origin: ORIGIN, cookie } });
}

async function rows(sql: string) {
  const admin = await connect(urls.adminUrl);
  const found = (await admin.query(sql)).rows;
  await admin.end();
  return found;
}

const jobs = (name: string) => rows(`select data from pgboss.job where name = '${name}'`);

describe("POST /api/notices/:id/run", () => {
  it("says a key is needed, and makes no run, when new readings are off", async () => {
    const off = await buildApp(settings(), false, undefined, { newReadings: false });
    const refused = await post(off, "/api/notices/run-4/run");
    expect(refused.statusCode).toBe(503);
    expect(refused.json().error).toBe("key_needed");
    expect(await rows("select id from run")).toEqual([]);
    expect((await post(off, "/api/notices/nothing/run")).statusCode).toBe(404);
    await off.close();
  });

  it("queues one run, and refuses a second while it is live", async () => {
    const first = await post(app, "/api/notices/run-1/run");
    expect(first.statusCode).toBe(202);
    const { runId } = first.json();
    expect((await jobs(RUN_QUEUE)).map((job) => job.data)).toEqual([{ companyId, noticeId: "run-1", runId }]);
    const second = await post(app, "/api/notices/run-1/run");
    expect(second.statusCode).toBe(409);
    expect(second.json().error).toBe("run_live");
    expect((await post(app, "/api/notices/nothing/run")).statusCode).toBe(404);
  });

  it("leaves no live run behind when the queue fails, and can be tried again", async () => {
    const broken = await buildApp(settings(), false, { send: async () => { throw new Error("queue is down"); } });
    const reply = await post(broken, "/api/notices/run-2/run");
    await broken.close();
    expect(reply.statusCode).toBe(503);
    expect(await rows("select status, error from run where notice_id = 'run-2'"))
      .toEqual([{ status: "failed", error: "could not be queued" }]);
    expect((await post(app, "/api/notices/run-2/run")).statusCode).toBe(202);
  });
});

describe("from the run route to a finished run", () => {
  it("reads the notice, waits for the decision, resumes once, and refuses another run", async () => {
    const { runId } = (await post(app, "/api/notices/run-3/run")).json();
    const { model } = fakeModel(() => answer());
    const worker = await startWorker({
      model, ledger: openLedger(newLedgerPath()), agentUrl: urls.agentUrl, pollSeconds: 0.5,
    });
    const status = async () => (await getRun(companyId, runId))!.status;
    await eventually(status, (s) => s === "waiting");
    const [{ id }] = await rows(`select id from review where run_id = '${runId}'`);

    const approve = await post(app, `/api/reviews/${id}/decision`, { action: "approve", version: 1 });
    expect(approve.statusCode).toBe(200);
    await eventually(status, (s) => s === "done");
    const again = await post(app, `/api/reviews/${id}/decision`,
      { action: "correct", version: 2, suggestion: "skip" });
    expect(again.statusCode).toBe(200);
    await worker.stop();
    expect(await jobs(RESUME_QUEUE)).toHaveLength(1);

    const rerun = await post(app, "/api/notices/run-3/run");
    expect(rerun.statusCode).toBe(409);
    expect(rerun.json().error).toBe("review_exists");
  });

  it("keeps the decision when the resume cannot be queued", async () => {
    const { runId } = (await post(app, "/api/notices/run-4/run")).json();
    const { model } = fakeModel(() => answer());
    const worker = await startWorker({
      model, ledger: openLedger(newLedgerPath()), agentUrl: urls.agentUrl, pollSeconds: 0.5,
    });
    await eventually(async () => (await getRun(companyId, runId))!.status, (s) => s === "waiting");
    await worker.stop();
    const [{ id }] = await rows(`select id from review where run_id = '${runId}'`);
    const broken = await buildApp(settings(), false, { send: async () => { throw new Error("queue is down"); } });
    const reply = await post(broken, `/api/reviews/${id}/decision`, { action: "approve", version: 1 });
    await broken.close();
    expect(reply.statusCode).toBe(200);
    expect(reply.json()).toMatchObject({ status: "approved", decidedBy: "Run Tester" });
    expect((await getRun(companyId, runId))!.status).toBe("waiting");
  });
});
