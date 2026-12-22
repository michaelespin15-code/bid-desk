import { migrate } from "./migrate.ts";
import { requiredEnv } from "./pool.ts";

try { process.loadEnvFile(); } catch { /* the variables may already be set, as in CI */ }

const applied = await migrate({
  adminUrl: requiredEnv("DATABASE_ADMIN_URL"),
  appUrl: requiredEnv("DATABASE_URL"),
  authUrl: requiredEnv("DATABASE_AUTH_URL"),
  agentUrl: requiredEnv("DATABASE_AGENT_URL"),
});
console.log(applied.length ? `applied ${applied.join(", ")}` : "nothing to apply");
