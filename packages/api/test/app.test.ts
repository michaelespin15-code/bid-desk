import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { connect, freshDatabase } from "../../../test-support/database.ts";
import { closePool, createReview, saveNotice } from "../../db/src/index.ts";
import { buildApp } from "../src/app.ts";
import fixtures from "../fixtures/sample.json" with { type: "json" };

const ORIGIN = "http://127.0.0.1:5173";
let app: FastifyInstance;
let adminUrl: string;
let nextIp = 1;

beforeAll(async () => {
  const urls = await freshDatabase("bid_desk_api_test");
  adminUrl = urls.adminUrl;
  for (const notice of fixtures.notices) await saveNotice(notice);
  app = await buildApp({ databaseUrl: urls.authUrl, secret: "s".repeat(40), origin: ORIGIN });
});
afterAll(async () => {
  await app?.close();
  await closePool();
});

type Method = "GET" | "POST" | "PUT";
interface Who { cookie?: string; ip?: string; origin?: string | null }

function call(method: Method, url: string, who: Who = {}, payload?: object) {
  const origin = who.origin === undefined ? ORIGIN : who.origin;
  return app.inject({
    method, url, payload,
    remoteAddress: who.ip ?? "10.0.0.1",
    headers: { ...(origin ? { origin } : {}), ...(who.cookie ? { cookie: who.cookie } : {}) },
  });
}

async function signUp(name: string): Promise<Who> {
  const ip = `10.0.1.${nextIp++}`;
  const reply = await call("POST", "/api/auth/sign-up/email", { ip },
    { name, email: `${name.toLowerCase().replace(/ /g, ".")}@example.com`, password: "a-long-test-password" });
  expect(reply.statusCode).toBe(200);
  const cookie = reply.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  return { cookie, ip };
}

async function newOwner(name: string) {
  const who = await signUp(name);
  const reply = await call("POST", "/api/company", who, { name: `${name} Co` });
  expect(reply.statusCode).toBe(201);
  expect(reply.json().role).toBe("owner");
  return { ...who, companyId: reply.json().id as string };
}

async function invited(owner: Who, name: string) {
  const invite = await call("POST", "/api/company/invites", owner, { role: "reviewer" });
  const id = invite.json().link.split("/").pop();
  const who = await signUp(name);
  const accepted = await call("POST", `/api/company/invites/${id}/accept`, who, {});
  expect(accepted.json()).toMatchObject({ id: expect.any(String), role: "reviewer" });
  return { ...who, inviteId: id as string };
}

// resolves once that many connections to this database are stuck behind a lock
async function waitingOnLock(count: number) {
  const watcher = await connect(adminUrl);
  const stuck = `select count(*)::int as n from pg_stat_activity
    where datname = current_database() and wait_event_type = 'Lock'`;
  while ((await watcher.query(stuck)).rows[0].n < count) await new Promise((r) => setTimeout(r, 50));
  await watcher.end();
}

function addReview(companyId: string, index = 0) {
  const { noticeId, findings } = fixtures.reviews[index]!;
  return createReview(companyId, { noticeId, runId: null, findings: findings as never, suggestion: "bid" });
}

describe("sessions", () => {
  it("sets an httpOnly, sameSite=lax session cookie", async () => {
    const reply = await call("POST", "/api/auth/sign-up/email", { ip: "10.0.2.1" },
      { name: "Cookie Check", email: "cookie@example.com", password: "a-long-test-password" });
    const header = [reply.headers["set-cookie"]].flat().join("\n");
    expect(header).toMatch(/session_token=[^\n]*HttpOnly/i);
    expect(header).toMatch(/SameSite=Lax/i);
  });

  it("refuses every data route without a session", async () => {
    for (const url of ["/api/notices", "/api/company", "/api/reviews/00000000-0000-0000-0000-000000000000"]) {
      expect((await call("GET", url)).statusCode).toBe(401);
    }
  });

  it("stops password guessing after five tries from one address, whatever it claims to be", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      const reply = await app.inject({
        method: "POST", url: "/api/auth/sign-in/email", remoteAddress: "10.0.3.1",
        headers: { origin: ORIGIN, "x-bid-desk-client-ip": `10.9.9.${i}`, "x-forwarded-for": `10.8.8.${i}` },
        payload: { email: "cookie@example.com", password: "wrong-password-here" },
      });
      statuses.push(reply.statusCode);
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429, 429]);
  });

  it("refuses a state change sent from another origin or with none", async () => {
    const who = await signUp("Origin Check");
    for (const origin of ["http://evil.example", null]) {
      const reply = await call("POST", "/api/company", { ...who, origin }, { name: "Planted" });
      expect(reply.statusCode).toBe(403);
      expect(reply.json().error).toBe("bad_origin");
    }
    expect((await call("GET", "/api/company", who)).json().error).toBe("no_company");
  });
});

describe("company walls", () => {
  it("answers 404 for another company's review on every route", async () => {
    const mine = await newOwner("Wall Mine");
    const theirs = await newOwner("Wall Theirs");
    const id = await addReview(theirs.companyId);
    expect((await call("GET", `/api/reviews/${id}`, theirs)).statusCode).toBe(200);
    expect((await call("GET", `/api/reviews/${id}`, mine)).statusCode).toBe(404);
    expect((await call("GET", `/api/reviews/${id}/history`, mine)).statusCode).toBe(404);
    const decision = await call("POST", `/api/reviews/${id}/decision`, mine, { action: "approve", version: 1 });
    expect(decision.statusCode).toBe(404);
    expect((await call("GET", "/api/reviews/not-an-id", mine)).statusCode).toBe(404);
  });

  it("shows each company only its own review state in the shared inbox", async () => {
    const mine = await newOwner("Inbox Mine");
    const theirs = await newOwner("Inbox Theirs");
    await addReview(theirs.companyId);
    const inbox = (await call("GET", "/api/notices", mine)).json();
    expect(inbox.total).toBe(5);
    expect(inbox.items.filter((item: { reviewId: string | null }) => item.reviewId)).toEqual([]);
    expect((await call("GET", "/api/notices?status=pending", mine)).json().total).toBe(0);
    expect((await call("GET", "/api/notices?status=pending", theirs)).json().total).toBe(1);
    expect((await call("GET", "/api/notices?status=none", theirs)).json().total).toBe(4);
    expect((await call("GET", "/api/notices?page=2", theirs)).json().items).toEqual([]);
    expect((await call("GET", "/api/notices?page=0", theirs)).statusCode).toBe(400);
    expect((await call("GET", "/api/notices?status=all", theirs)).statusCode).toBe(400);
  });
});

describe("company and invites", () => {
  it("lets only the owner change the profile or invite", async () => {
    const owner = await newOwner("Role Owner");
    const reviewer = await invited(owner, "Role Reviewer");
    const profile = { trades: ["painting"], canPostBond: true, licenses: "Home improvement" };
    expect((await call("PUT", "/api/company", reviewer, profile)).statusCode).toBe(403);
    expect((await call("POST", "/api/company/invites", reviewer, { role: "reviewer" })).statusCode).toBe(403);
    expect((await call("PUT", "/api/company", owner, profile)).statusCode).toBe(200);
    expect((await call("GET", "/api/company", reviewer)).json()).toMatchObject({ ...profile, role: "reviewer" });
  });

  it("rejects a profile with a wrong type or an extra field", async () => {
    const owner = await newOwner("Strict Owner");
    const profile = { trades: [], canPostBond: false, licenses: "" };
    expect((await call("PUT", "/api/company", owner, { ...profile, canPostBond: "no" })).statusCode).toBe(400);
    expect((await call("PUT", "/api/company", owner, { ...profile, role: "owner" })).statusCode).toBe(400);
  });

  it("lets an invite link be used once", async () => {
    const owner = await newOwner("Once Owner");
    const first = await invited(owner, "Once First");
    const second = await signUp("Once Second");
    const reply = await call("POST", `/api/company/invites/${first.inviteId}/accept`, second, {});
    expect(reply.statusCode).toBe(404);
  });

  it("refuses an expired link", async () => {
    const owner = await newOwner("Late Owner");
    const invite = await call("POST", "/api/company/invites", owner, { role: "reviewer" });
    const id = invite.json().link.split("/").pop();
    const admin = await connect(adminUrl);
    await admin.query("update invite set expires_at = now() - interval '1 minute' where id = $1", [id]);
    await admin.end();
    const late = await signUp("Late Person");
    expect((await call("POST", `/api/company/invites/${id}/accept`, late, {})).statusCode).toBe(404);
  });

  it("does not put a user in two companies", async () => {
    const owner = await newOwner("Twice Owner");
    expect((await call("POST", "/api/company", owner, { name: "Second" })).statusCode).toBe(409);
  });
});

describe("decisions", () => {
  it("lets one of two simultaneous deciders win and tells the other who did", async () => {
    const owner = await newOwner("Race Owner");
    const reviewer = await invited(owner, "Race Reviewer");
    const id = await addReview(owner.companyId);
    // hold the row so that both requests are certainly in flight together
    const admin = await connect(adminUrl);
    await admin.query("begin");
    await admin.query("select 1 from review where id = $1 for update", [id]);
    const approve = { action: "approve", version: 1 };
    const both = Promise.all([owner, reviewer].map((who) => call("POST", `/api/reviews/${id}/decision`, who, approve)));
    await waitingOnLock(2);
    await admin.query("commit");
    await admin.end();
    const replies = await both;
    expect(replies.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const winner = replies[0]!.statusCode === 200 ? "Race Owner" : "Race Reviewer";
    expect(replies.find((r) => r.statusCode === 409)!.json()).toMatchObject({
      error: "already_decided", decidedBy: winner, version: 2,
    });
    expect((await call("GET", `/api/reviews/${id}/history`, owner)).json().items).toHaveLength(1);
  });

  it("keeps what was there before a correction, and works out the new suggestion", async () => {
    const owner = await newOwner("Fix Owner");
    const id = await addReview(owner.companyId);
    const { findings } = fixtures.reviews[0]!;
    const fixed = { ...findings, meeting: null };
    const reply = await call("POST", `/api/reviews/${id}/decision`, owner,
      { action: "correct", findings: fixed, version: 1 });
    expect(reply.statusCode).toBe(200);
    // the new profile cannot post a bond, and the sample asks for one
    expect(reply.json()).toMatchObject({ status: "corrected", suggestion: "skip", version: 2, decidedBy: "Fix Owner" });
    const [entry] = (await call("GET", `/api/reviews/${id}/history`, owner)).json().items;
    expect(entry).toMatchObject({ userName: "Fix Owner", action: "correct", previousSuggestion: "bid" });
    expect(entry.previousFindings).toEqual(findings);
    expect(entry.findings).toEqual(fixed);
  });

  it("rejects a quote that is not word for word in the notice", async () => {
    const owner = await newOwner("Quote Owner");
    const id = await addReview(owner.companyId);
    const findings = { ...fixtures.reviews[0]!.findings,
      bondOrInsurance: { quote: "A bid bond of 10 percent is required." } };
    const reply = await call("POST", `/api/reviews/${id}/decision`, owner,
      { action: "correct", findings, version: 1 });
    expect(reply.statusCode).toBe(400);
    expect(reply.json()).toMatchObject({ error: "quote_not_in_notice", fields: ["bondOrInsurance"] });
  });

  it("rejects a decision body that does not fit its action", async () => {
    const owner = await newOwner("Body Owner");
    const id = await addReview(owner.companyId);
    const url = `/api/reviews/${id}/decision`;
    for (const body of [
      { action: "approve", suggestion: "skip", version: 1 },
      { action: "correct", version: 1 },
      { action: "approve" },
      { action: "submit", version: 1 },
      { action: "correct", findings: { dueAt: null }, version: 1 },
    ]) {
      expect((await call("POST", url, owner, body)).statusCode, JSON.stringify(body)).toBe(400);
    }
  });
});
