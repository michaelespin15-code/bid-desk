import { closePool, requiredEnv } from "@bid-desk/db";
import { createAuth } from "./auth.ts";
import { settingsFromEnv } from "./settings.ts";
import { seed } from "./seed.ts";

const { auth, options } = createAuth(settingsFromEnv());
const emails = await seed(auth, requiredEnv("SEED_PASSWORD"));
console.log(`seeded; sign in as ${emails.join(" or ")} with the SEED_PASSWORD you set`);
await options.database.end();
await closePool();
