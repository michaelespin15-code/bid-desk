import type { Findings, Suggestion } from "@bid-desk/shared";
import { appPool } from "./pool.ts";
import { RUN_QUEUE } from "./queue.ts";
import { withCompany, type Tx } from "./scope.ts";

export type RunStatus = "queued" | "running" | "waiting" | "done" | "failed";
export interface Run {
  id: string; noticeId: string; status: RunStatus; model: string | null; error: string | null;
  toolCalls: { name: string; args: unknown }[]; dropped: unknown[];
  inputTokens: number; outputTokens: number; costUsd: number; seconds: number;
}
export interface Usage {
  model?: string; inputTokens?: number; outputTokens?: number; costUsd?: number; seconds: number;
  toolCalls?: Run["toolCalls"];
}

// returns null when a run for this notice is live or the company already has its review
export async function startRun(companyId: string, noticeId: string): Promise<string | null> {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query(
      `insert into run (company_id, notice_id)
       select $1::uuid, $2::text
       where not exists (select 1 from review where company_id = $1 and notice_id = $2)
       on conflict (company_id, notice_id) where status in ('queued', 'running') do nothing
       returning id`,
      [companyId, noticeId]);
    return rows[0]?.id ?? null;
  });
}

export async function hasReview(companyId: string, noticeId: string): Promise<boolean> {
  return withCompany(companyId, async (tx) => {
    const { rowCount } = await tx.query(
      "select 1 from review where company_id = $1 and notice_id = $2", [companyId, noticeId]);
    return rowCount !== 0;
  });
}

export async function getRun(companyId: string, runId: string): Promise<Run | null> {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query(
      `select id, notice_id as "noticeId", status, model, error, tool_calls as "toolCalls", dropped,
              input_tokens as "inputTokens", output_tokens as "outputTokens",
              cost_usd::float8 as "costUsd", seconds::float8 as "seconds"
       from run where id = $1`,
      [runId]);
    return rows[0] ?? null;
  });
}

// each move names the states it may leave, so a late or repeated job cannot reopen a finished run
async function move(tx: Tx, runId: string, status: RunStatus, from: RunStatus[], error: string | null = null) {
  const { rowCount } = await tx.query(
    "update run set status = $2, error = $3, updated_at = now() where id = $1 and status = any($4)",
    [runId, status, error, from]);
  return rowCount !== 0;
}

export const markRunning = (companyId: string, runId: string) =>
  withCompany(companyId, (tx) => move(tx, runId, "running", ["queued", "running"]));

export const markWaiting = (companyId: string, runId: string) =>
  withCompany(companyId, (tx) => move(tx, runId, "waiting", ["running"]));

export const markDone = (companyId: string, runId: string) =>
  withCompany(companyId, (tx) => move(tx, runId, "done", ["waiting"]));

// a run that already made its review has done the paid work: it waits for the person, not failed
export async function failRun(companyId: string, runId: string, reason: string): Promise<void> {
  await withCompany(companyId, async (tx) => {
    const { rowCount } = await tx.query("select 1 from review where run_id = $1", [runId]);
    if (rowCount) await move(tx, runId, "waiting", ["queued", "running"]);
    else await move(tx, runId, "failed", ["queued", "running"], reason);
  });
}

// where a notice stands for one company: its newest run, whatever became of it
export interface RunState { status: RunStatus; error: string | null }

export async function latestRun(companyId: string, noticeId: string): Promise<RunState | null> {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query(
      `select status, error from run where company_id = $1 and notice_id = $2
       order by created_at desc limit 1`,
      [companyId, noticeId]);
    return rows[0] ?? null;
  });
}

// added to what is there, so retries add up
export async function recordUsage(companyId: string, runId: string, usage: Usage): Promise<void> {
  await withCompany(companyId, (tx) => tx.query(
    `update run set model = coalesce($2, model), input_tokens = input_tokens + $3,
       output_tokens = output_tokens + $4, cost_usd = cost_usd + $5, seconds = seconds + $6,
       tool_calls = tool_calls || $7::jsonb, updated_at = now()
     where id = $1`,
    [runId, usage.model ?? null, usage.inputTokens ?? 0, usage.outputTokens ?? 0, usage.costUsd ?? 0,
      usage.seconds, JSON.stringify(usage.toolCalls ?? [])]));
}

export async function recordDropped(companyId: string, runId: string, dropped: unknown[]): Promise<void> {
  await withCompany(companyId, (tx) =>
    tx.query("update run set dropped = $2::jsonb where id = $1", [runId, JSON.stringify(dropped)]));
}

// safe to repeat: a retry after a crash gets the review the first try made
export async function createRunReview(
  companyId: string, runId: string, noticeId: string, findings: Findings, suggestion: Suggestion,
): Promise<string | null> {
  return withCompany(companyId, async (tx) => {
    await tx.query(
      `insert into review (company_id, notice_id, run_id, findings, suggestion)
       values ($1, $2, $3, $4, $5) on conflict (company_id, notice_id) do nothing`,
      [companyId, noticeId, runId, findings, suggestion]);
    const { rows } = await tx.query("select id from review where run_id = $1", [runId]);
    return rows[0]?.id ?? null;
  });
}

export async function runOfReview(companyId: string, reviewId: string): Promise<string | null> {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query("select run_id from review where id = $1", [reviewId]);
    return rows[0]?.run_id ?? null;
  });
}

export async function hasLiveJob(runId: string): Promise<boolean> {
  const { rowCount } = await appPool().query(
    `select 1 from pgboss.job where name = $2 and data->>'runId' = $1
       and state in ('created', 'retry', 'active') limit 1`,
    [runId, RUN_QUEUE]);
  return rowCount !== 0;
}
