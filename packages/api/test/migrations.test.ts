import { expect, it } from "vitest";
import { getMigrations } from "better-auth/db/migration";
import { freshDatabase } from "../../../test-support/database.ts";
import { migrate } from "../../db/src/index.ts";
import { authOptions } from "../src/auth.ts";

it("leaves nothing for better-auth to add, and running again changes nothing", async () => {
  const urls = await freshDatabase("bid_desk_migration_test");
  const options = authOptions({ databaseUrl: urls.adminUrl, secret: "s".repeat(40), origin: "http://127.0.0.1" });
  const { toBeCreated, toBeAdded } = await getMigrations(options);
  await options.database.end();
  expect([toBeCreated, toBeAdded]).toEqual([[], []]);
  expect(await migrate(urls)).toEqual([]);
});
