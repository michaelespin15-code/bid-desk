import { requiredEnv } from "@bid-desk/db";
import type { AuthSettings } from "./auth.ts";

export function settingsFromEnv(): AuthSettings {
  try { process.loadEnvFile(); } catch { /* the variables may already be set, as in CI */ }
  return {
    databaseUrl: requiredEnv("DATABASE_AUTH_URL"),
    secret: requiredEnv("BETTER_AUTH_SECRET"),
    origin: requiredEnv("APP_ORIGIN"),
  };
}
