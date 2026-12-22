import { PgBoss, type ConstructorOptions } from "pg-boss";
import { requiredEnv } from "./pool.ts";

export const RUN_QUEUE = "review-run";
export const RESUME_QUEUE = "review-resume";
export interface RunJob { companyId: string; noticeId: string; runId: string }
export interface ResumeJob { companyId: string; runId: string; reviewId: string }

// the app's role may move jobs but not change the queue's tables; migrate() installs those
export function createRunQueue(connectionString = requiredEnv("DATABASE_URL"), options: ConstructorOptions = {}): PgBoss {
  const boss = new PgBoss({
    connectionString, migrate: false, createSchema: false, schedule: false, max: 3, ...options,
  });
  boss.on("error", (error) => console.error(`queue: ${error.message}`));
  return boss;
}
