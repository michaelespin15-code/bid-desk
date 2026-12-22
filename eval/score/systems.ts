import { randomUUID } from "node:crypto";
import { MemorySaver } from "@langchain/langgraph";
import type { Dropped } from "../../packages/agent/src/check.ts";
import { buildGraph, firstState } from "../../packages/agent/src/graph.ts";
import type { Model, ModelReply } from "../../packages/agent/src/model.ts";
import { paidCall, type Ledger } from "../../packages/agent/src/spend.ts";
import { getRun, startRun } from "../../packages/db/src/runs.ts";
import type { Findings } from "../../packages/shared/src/index.ts";
import { agentView, type KeyNotice } from "./data.ts";
import { keywordFindings } from "./keywords.ts";
import { onePromptFindings, onePromptRequest } from "./one-prompt.ts";

export const SYSTEMS = ["keywords", "one-prompt", "agent"] as const;
export type SystemName = (typeof SYSTEMS)[number];

export interface Saved {
  id: string; run: number; findings: Findings | null; replies: ModelReply[]; dropped: Dropped[];
  toolCalls: { name: string; args: unknown }[]; costUsd: number; seconds: number; error?: string;
}
export type Runner = (notice: KeyNotice, run: number) => Promise<Saved>;

const ATTEMPTS = 4;
const busy = (error: unknown) => {
  const status = (error as { status?: number }).status;
  return status === 429 || (status ?? 0) >= 500 || /^APIConnection/.test((error as Error).constructor.name);
};

// keeps every reply and its cost. A busy service or a lost connection is asked again. paidCall reserved the first
// attempt; each further one reserves its own worst case, which stays counted
export function recording(model: Model, ledger: Ledger, pause = 5000) {
  const replies: ModelReply[] = [];
  const recorded: Model = {
    ...model,
    async call(request) {
      for (let attempt = 1; ; attempt++) {
        try {
          const reply = await model.call(request);
          replies.push(reply);
          return reply;
        } catch (error) {
          if (attempt === ATTEMPTS || !busy(error)) throw error;
          await new Promise((done) => setTimeout(done, pause * attempt));
          ledger.reserve(model.maxInputTokens(request) * model.price.input + model.maxOutputTokens * model.price.output);
        }
      }
    },
  };
  const costUsd = () => replies.reduce((sum, { usage }) =>
    sum + (usage.inputTokens * model.price.input + usage.outputTokens * model.price.output) / 1e9, 0);
  return { model: recorded, replies, costUsd };
}

type Outcome = Pick<Saved, "findings" | "dropped" | "toolCalls">;

async function timed(
  id: string, run: number, tape: ReturnType<typeof recording> | null, work: () => Promise<Outcome>,
): Promise<Saved> {
  const start = performance.now();
  let outcome: Outcome & { error?: string };
  try {
    outcome = await work();
  } catch (error) {
    // the limit is not this notice's failure: stop everything
    if ((error as Error).constructor.name === "BudgetExceeded") throw error;
    outcome = { findings: null, dropped: [], toolCalls: [], error: (error as Error).message };
  }
  return {
    id, run, ...outcome, replies: tape?.replies ?? [], costUsd: tape?.costUsd() ?? 0,
    seconds: (performance.now() - start) / 1000,
  };
}

export const keywordsRunner: Runner = (notice, run) =>
  timed(notice.request_id, run, null, async () =>
    ({ findings: keywordFindings(notice.text, notice.startDate), dropped: [], toolCalls: [] }));

export function onePromptRunner(model: Model, ledger: Ledger): Runner {
  return (notice, run) => {
    const tape = recording(model, ledger);
    return timed(notice.request_id, run, tape, async () => {
      const reply = await paidCall(tape.model, ledger, onePromptRequest(agentView(notice), randomUUID()));
      return { findings: onePromptFindings(reply.answer), dropped: [], toolCalls: [] };
    });
  };
}

// one company per repeat, because a company can review a notice only once
export function agentRunner(model: Model, ledger: Ledger, companies: string[]): Runner {
  return (notice, run) => {
    const tape = recording(model, ledger);
    return timed(notice.request_id, run, tape, async () => {
      const companyId = companies[run - 1]!;
      const runId = await startRun(companyId, notice.request_id);
      if (!runId) throw new Error("this company already has a review of the notice");
      const graph = buildGraph({
        model: tape.model, ledger, checkpointer: new MemorySaver(),
        now: () => new Date(`${notice.startDate}T12:00:00Z`),
      });
      const state = await graph.invoke(await firstState(companyId, notice.request_id, runId),
        { configurable: { thread_id: runId }, durability: "sync", recursionLimit: 40 });
      const record = (await getRun(companyId, runId))!;
      return { findings: state.findings, dropped: record.dropped as Dropped[], toolCalls: record.toolCalls };
    });
  };
}
