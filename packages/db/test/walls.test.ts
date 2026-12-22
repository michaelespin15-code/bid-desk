import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { connect, freshDatabase } from "../../../test-support/database.ts";
import {
  appPool, closePool, createCompany, createInvite, createReview, createRunQueue, decide, RUN_QUEUE,
  saveNotice, startRun, withCompany,
} from "../src/index.ts";

const noFindings = {
  dueAt: null, meeting: null, questionsDueAt: null, bondOrInsurance: null, licenseOrExperience: null,
};
const WALLED = ["company", "member", "invite", "run", "review", "decision"];
interface Side { userId: string; companyId: string; runId: string; reviewId: string }

let app: pg.Client;
let admin: pg.Client;
let a: Side;
let b: Side;
let urls: Awaited<ReturnType<typeof freshDatabase>>;

async function side(label: string): Promise<Side> {
  const userId = `user-${label}`;
  await admin.query(
    `insert into "user" (id, name, email, "emailVerified") values ($1, $1, $1 || '@example.com', false)`, [userId]);
  const companyId = await createCompany(userId, label, `Company ${label}`);
  await createInvite(companyId, userId, "reviewer");
  const runId = (await startRun(companyId, "n1"))!;
  const reviewId = await createReview(companyId,
    { noticeId: "n1", runId, findings: noFindings, suggestion: "ask_city" });
  await decide(companyId, reviewId, { userId, userName: label, action: "approve", version: 1 });
  return { userId, companyId, runId, reviewId };
}

beforeAll(async () => {
  urls = await freshDatabase("bid_desk_db_test");
  admin = await connect(urls.adminUrl);
  await saveNotice({
    id: "n1", agency: "Parks", title: "Fences", category: null, method: null, pin: null,
    startDate: null, officialDueAt: null, text: "Bids are due soon.",
  });
  a = await side("a");
  b = await side("b");
  // exactly what the running app logs in as
  app = await connect(urls.appUrl);
});
afterAll(async () => {
  await app?.end();
  await admin?.end();
  await closePool();
});

async function asCompany<T>(companyId: string, fn: () => Promise<T>): Promise<T> {
  await app.query("begin");
  try {
    await app.query("select set_config('app.company_id', $1, true)", [companyId]);
    return await fn();
  } finally {
    await app.query("rollback");
  }
}

describe("the database itself keeps companies apart", () => {
  it("logs in as a role that owns no table and cannot bypass the rules", async () => {
    const { rows } = await app.query(
      `select rolsuper, rolbypassrls,
              (select count(*)::int from pg_tables where tableowner = current_user) as owned
       from pg_roles where rolname = current_user`);
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false, owned: 0 });
  });

  it("has row-level security on every table that carries a company", async () => {
    const { rows } = await admin.query(
      `select c.relname, c.relrowsecurity from pg_class c
       join pg_attribute at on at.attrelid = c.oid and at.attname = 'company_id'
       where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace`);
    expect(rows.map((row) => row.relname).sort()).toEqual(WALLED.filter((t) => t !== "company").sort());
    expect(rows.every((row) => row.relrowsecurity)).toBe(true);
  });

  it("shows no company rows at all when no company is set", async () => {
    for (const table of WALLED) {
      expect((await app.query(`select * from ${table}`)).rows, table).toEqual([]);
    }
  });

  it("returns only the set company's rows from plain SQL with no where clause", async () => {
    await asCompany(a.companyId, async () => {
      for (const table of WALLED) {
        const column = table === "company" ? "id" : "company_id";
        const { rows } = await app.query(`select ${column} as owner from ${table}`);
        expect(rows.map((row) => row.owner), table).toEqual([a.companyId]);
      }
      expect((await app.query("select * from review where id = $1", [b.reviewId])).rows).toEqual([]);
    });
  });

  it("cannot change another company's rows", async () => {
    await asCompany(a.companyId, async () => {
      expect((await app.query("update review set suggestion = 'bid' where id = $1", [b.reviewId])).rowCount).toBe(0);
      expect((await app.query("update run set status = 'failed' where id = $1", [b.runId])).rowCount).toBe(0);
      expect((await app.query("update company set name = 'taken' where id = $1", [b.companyId])).rowCount).toBe(0);
    });
  });

  it("cannot write a row into another company, or point its own row at another's", async () => {
    await expect(asCompany(a.companyId, () => app.query(
      "insert into run (company_id, notice_id) values ($1, 'n1')", [b.companyId]))).rejects.toThrow(/row-level security/);
    await expect(asCompany(a.companyId, () => app.query(
      `insert into decision (company_id, review_id, user_id, user_name, action, from_version,
         previous_findings, previous_suggestion, findings, suggestion)
       values ($1, $2, $3, 'a', 'approve', 9, '{}', 'bid', '{}', 'bid')`,
      [a.companyId, b.reviewId, a.userId]))).rejects.toThrow(/foreign key/);
    await saveNotice({
      id: "n2", agency: "Parks", title: "Gates", category: null, method: null, pin: null,
      startDate: null, officialDueAt: null, text: "Soon.",
    });
    await expect(createReview(a.companyId,
      { noticeId: "n2", runId: b.runId, findings: noFindings, suggestion: "bid" })).rejects.toThrow(/foreign key/);
  });

  it("lets a user with no company set read only their own membership", async () => {
    await app.query("begin");
    await app.query("select set_config('app.user_id', $1, true)", [a.userId]);
    const { rows } = await app.query("select user_id from member");
    await app.query("rollback");
    expect(rows).toEqual([{ user_id: a.userId }]);
  });

  it("forgets the company when the transaction ends, even on a reused connection", async () => {
    await withCompany(a.companyId, (tx) => tx.query("select 1"));
    expect((await appPool().query("select * from review")).rows).toEqual([]);
  });

  it("survives Postgres closing an idle connection", async () => {
    await withCompany(a.companyId, (tx) => tx.query("select 1"));
    await admin.query(`select pg_terminate_backend(pid) from pg_stat_activity
      where datname = current_database() and usename = 'bid_app' and state = 'idle'
        and query = 'commit'`);
    await new Promise((resolve) => setTimeout(resolve, 200));
    const { rows } = await withCompany(a.companyId, (tx) => tx.query("select id from company"));
    expect(rows).toEqual([{ id: a.companyId }]);
  });

  it("cannot read sessions, password hashes or other users' emails", async () => {
    for (const table of [`"user"`, "session", "account", "verification"]) {
      await expect(app.query(`select * from ${table}`), table).rejects.toThrow(/permission denied/);
    }
  });

  it("cannot rewrite or remove a decision, even its own company's", async () => {
    for (const statement of ["update decision set user_name = 'someone else'", "delete from decision"]) {
      await expect(asCompany(a.companyId, () => app.query(statement))).rejects.toThrow(/permission denied/);
    }
  });
});

describe("runs and the queue, as the app's role", () => {
  it("starts one live run per company and notice", async () => {
    await saveNotice({
      id: "n3", agency: "Parks", title: "Benches", category: null, method: null, pin: null,
      startDate: null, officialDueAt: null, text: "Soon.",
    });
    expect(await startRun(a.companyId, "n3")).toEqual(expect.any(String));
    expect(await startRun(a.companyId, "n3")).toBeNull();
    expect(await startRun(b.companyId, "n3")).toEqual(expect.any(String));
  });

  it("can send, take and finish a job without the right to change tables", async () => {
    const boss = createRunQueue(urls.appUrl);
    const failures: Error[] = [];
    boss.on("error", (error) => failures.push(error));
    await boss.start();
    const job = { companyId: a.companyId, noticeId: "n3" };
    await boss.send(RUN_QUEUE, job);
    const [taken] = await boss.fetch(RUN_QUEUE);
    expect(taken!.data).toEqual(job);
    await boss.complete(RUN_QUEUE, taken!.id);
    await boss.stop();
    expect(failures).toEqual([]);
    await expect(app.query("create table pgboss.mine (id int)")).rejects.toThrow(/permission denied/);
  });
});
