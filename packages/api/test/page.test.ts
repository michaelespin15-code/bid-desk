import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { freshDatabase } from "../../../test-support/database.ts";
import { closePool, createReview, failRun, markRunning, saveNotice, startRun } from "../../db/src/index.ts";
import { buildApp } from "../src/app.ts";
import fixtures from "../fixtures/sample.json" with { type: "json" };

// what the page needs to say where a notice stands: not read, waiting, reading, failed or ready
const ORIGIN = "http://127.0.0.1:5173";
let app: FastifyInstance;
let nextIp = 1;
let mine: Owner;
let theirs: Owner;

interface Owner { cookie: string; companyId: string }

beforeAll(async () => {
  const urls = await freshDatabase("bid_desk_page_test");
  for (const notice of fixtures.notices) await saveNotice(notice);
  app = await buildApp({ databaseUrl: urls.authUrl, secret: "s".repeat(40), origin: ORIGIN },
    false, { send: async () => "job" });
  mine = await owner("mine");
  theirs = await owner("theirs");
});
afterAll(async () => {
  await app?.close();
  await closePool();
});

async function owner(name: string): Promise<Owner> {
  const remoteAddress = `10.1.0.${nextIp++}`;
  const signUp = await app.inject({
    method: "POST", url: "/api/auth/sign-up/email", remoteAddress, headers: { origin: ORIGIN },
    payload: { name, email: `${name}@example.com`, password: "a-long-test-password" },
  });
  const cookie = signUp.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const company = await app.inject({
    method: "POST", url: "/api/company", headers: { origin: ORIGIN, cookie }, payload: { name },
  });
  return { cookie, companyId: company.json().id };
}

const get = async (who: Owner, url: string) =>
  app.inject({ method: "GET", url, headers: { cookie: who.cookie } });

const inboxRun = async (who: Owner, noticeId: string) =>
  (await get(who, "/api/notices")).json().items.find((item: { noticeId: string }) => item.noticeId === noticeId).run;

describe("where a notice stands", () => {
  it("is null until a run starts, then follows the newest run with its reason", async () => {
    expect(await inboxRun(mine, "sample-001")).toBeNull();
    const first = (await startRun(mine.companyId, "sample-001"))!;
    expect(await inboxRun(mine, "sample-001")).toEqual({ status: "queued", error: null });
    await markRunning(mine.companyId, first);
    await failRun(mine.companyId, first, "the model's reply could not be read");
    expect(await inboxRun(mine, "sample-001"))
      .toEqual({ status: "failed", error: "the model's reply could not be read" });
    await startRun(mine.companyId, "sample-001");
    expect(await inboxRun(mine, "sample-001")).toEqual({ status: "queued", error: null });
    expect(await inboxRun(theirs, "sample-001")).toBeNull();
  });

  it("gives one notice with its text, run and review id before there is a review", async () => {
    const unread = await get(mine, "/api/notices/sample-002");
    expect(unread.json()).toMatchObject({
      notice: { id: "sample-002", text: fixtures.notices[1]!.text }, run: null, reviewId: null,
    });
    await startRun(mine.companyId, "sample-002");
    expect((await get(mine, "/api/notices/sample-002")).json().run).toEqual({ status: "queued", error: null });
    expect((await get(theirs, "/api/notices/sample-002")).json().run).toBeNull();
    expect((await get(mine, "/api/notices/nothing")).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: "/api/notices/sample-002" })).statusCode).toBe(401);
  });

  it("names the review on the notice and the run on the review, never another company's", async () => {
    const { findings } = fixtures.reviews[2]!;
    const reviewId = await createReview(mine.companyId,
      { noticeId: "sample-003", runId: null, findings: findings as never, suggestion: "bid" });
    expect((await get(mine, "/api/notices/sample-003")).json().reviewId).toBe(reviewId);
    expect((await get(theirs, "/api/notices/sample-003")).json().reviewId).toBeNull();
    expect((await get(mine, `/api/reviews/${reviewId}`)).json().run).toBeNull();
  });
});
