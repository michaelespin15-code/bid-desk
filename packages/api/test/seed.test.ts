import { afterAll, expect, it } from "vitest";
import { connect, freshDatabase } from "../../../test-support/database.ts";
import { closePool } from "../../db/src/index.ts";
import { unquotedFields } from "../../shared/src/index.ts";
import { createAuth } from "../src/auth.ts";
import { seed } from "../src/seed.ts";
import fixtures from "../fixtures/sample.json" with { type: "json" };

afterAll(closePool);

it("uses only quotes that are word for word in the sample notices", () => {
  for (const { noticeId, findings } of fixtures.reviews) {
    const notice = fixtures.notices.find((n) => n.id === noticeId)!;
    expect(unquotedFields(findings as never, notice.text), noticeId).toEqual([]);
  }
});

it("makes two companies with reviews, and can be run twice", async () => {
  const urls = await freshDatabase("bid_desk_seed_test");
  const { auth, options } = createAuth({ databaseUrl: urls.authUrl, secret: "s".repeat(40), origin: "http://127.0.0.1" });
  await seed(auth, "a-long-test-password");
  await seed(auth, "a-long-test-password");
  await options.database.end();
  const admin = await connect(urls.adminUrl);
  const { rows } = await admin.query(
    "select (select count(*)::int from company) as companies, (select count(*)::int from review) as reviews");
  await admin.end();
  expect(rows[0]).toEqual({ companies: 2, reviews: 6 });
});
