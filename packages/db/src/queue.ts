import { PgBoss } from "pg-boss";
import { requiredEnv } from "./pool.ts";

export const RUN_QUEUE = "review-run";
export interface RunJob { companyId: string; noticeId: string }

// the app's role may move jobs but not change the queue's tables; migrate() installs those
export function createRunQueue(connectionString = requiredEnv("DATABASE_URL")): PgBoss {
  return new PgBoss({ connectionString, migrate: false, createSchema: false, schedule: false, max: 3 });
}
