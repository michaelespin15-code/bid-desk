import {
  createRunQueue, failRun, getRun, hasLiveJob, markDone, markRunning, markWaiting, openPool,
  RESUME_QUEUE, RUN_QUEUE, type ResumeJob, type RunJob,
} from "@bid-desk/db";
import { Command } from "@langchain/langgraph";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import type { ConstructorOptions, JobWithMetadata } from "pg-boss";
import type pg from "pg";
import { BadReply } from "./check.ts";
import { buildGraph, firstState, type AgentParts } from "./graph.ts";
import { BudgetExceeded } from "./spend.ts";

export interface WorkerSettings extends Omit<AgentParts, "checkpointer"> {
  agentUrl: string;
  queue?: ConstructorOptions;
  pollSeconds?: number;
  // how long a run must have been quiet before the sweep looks at it
  idleSeconds?: number;
  sweepSeconds?: number;
}
type Graph = ReturnType<typeof buildGraph>;

// "sync": the checkpoint is on disk before the next step starts, so a paid reply is not lost to a crash
const thread = (runId: string) => ({ configurable: { thread_id: runId }, durability: "sync" as const });

async function runReview(graph: Graph, { companyId, noticeId, runId }: RunJob) {
  if (!(await markRunning(companyId, runId))) return;
  const saved = await graph.getState(thread(runId));
  const input = saved.values.runId ? null : await firstState(companyId, noticeId, runId);
  await graph.invoke(input, thread(runId));
  await markWaiting(companyId, runId);
}

async function finishRun(graph: Graph, { companyId, runId, reviewId }: ResumeJob) {
  const run = await getRun(companyId, runId);
  // the person was quicker than the worker's last step: the queue tries again shortly
  if (run?.status === "queued" || run?.status === "running") throw new Error(`run ${runId} is not waiting yet`);
  if (run?.status !== "waiting") return;
  const saved = await graph.getState(thread(runId));
  if (saved.next.length) {
    // a run that stopped after making its review may not have reached the wait step
    if (!saved.tasks.some((task) => task.interrupts.length)) await graph.invoke(null, thread(runId));
    await graph.invoke(new Command({ resume: { reviewId } }), thread(runId));
  }
  await markDone(companyId, runId);
}

// reasons shown to the person are plain and fixed; the detail goes to the worker's log
function finalReason(error: unknown): string | null {
  if (error instanceof BudgetExceeded) return "the spending limit does not allow another model call";
  if (error instanceof BadReply) return "the model's reply could not be read";
  return null;
}

async function handleRun(graph: Graph, job: { data: RunJob; retryCount: number; retryLimit: number }) {
  try {
    await runReview(graph, job.data);
  } catch (error) {
    const { companyId, runId } = job.data;
    console.error(`run ${runId}, try ${job.retryCount + 1}: ${(error as Error).message}`);
    const reason = finalReason(error);
    // asking again cannot help, so the job counts as handled
    if (reason) return failRun(companyId, runId, reason);
    if (job.retryCount >= job.retryLimit) {
      await failRun(companyId, runId, `the reading failed after ${job.retryCount + 1} tries`);
    }
    throw error;
  }
}

export async function sweep(agent: pg.Pool, idleSeconds: number): Promise<void> {
  const { rows } = await agent.query("select id, company_id from agent.unfinished_runs($1)", [idleSeconds]);
  for (const run of rows) {
    if (await hasLiveJob(run.id)) continue;
    await failRun(run.company_id, run.id, "the worker stopped before finishing and no retry is left");
  }
}

export async function startWorker(settings: WorkerSettings) {
  const { agentUrl, queue, pollSeconds = 2, idleSeconds = 60, sweepSeconds = 180, ...parts } = settings;
  const agent = openPool(agentUrl, 3);
  const checkpointer = new PostgresSaver(agent, undefined, { schema: "agent" });
  const graph = buildGraph({ ...parts, checkpointer });
  const boss = createRunQueue(undefined, queue);
  await boss.start();
  const options = { includeMetadata: true as const, pollingIntervalSeconds: pollSeconds };
  await boss.work(RUN_QUEUE, options, async ([job]: JobWithMetadata<RunJob>[]) => handleRun(graph, job!));
  await boss.work(RESUME_QUEUE, options, async ([job]: JobWithMetadata<ResumeJob>[]) => finishRun(graph, job!.data));
  const sweepLogged = () => sweep(agent, idleSeconds).catch((error) => console.error(`sweep: ${error.message}`));
  await sweepLogged();
  const timer = setInterval(sweepLogged, sweepSeconds * 1000);
  let stopped: Promise<void> | undefined;
  const stop = async () => {
    clearInterval(timer);
    await boss.stop();
    await agent.end();
  };
  // a second signal or call waits for the first
  return { stop: () => (stopped ??= stop()) };
}
