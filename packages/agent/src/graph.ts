import { createRunReview, getCompany, noticeForAgent, recordDropped, recordUsage } from "@bid-desk/db";
import { suggest, type Findings } from "@bid-desk/shared";
import { Annotation, END, interrupt, START, StateGraph, type BaseCheckpointSaver } from "@langchain/langgraph";
import { ANSWER_SCHEMA, BadReply, check, parseAnswer, storable } from "./check.ts";
import type { Message, Model, ToolCall } from "./model.ts";
import { dataBlock, noticeMessage, SYSTEM_PROMPT } from "./prompt.ts";
import { paidCall, type Ledger } from "./spend.ts";
import { MAX_TOOL_CALLS, runTool, TOOLS } from "./tools.ts";

export const AgentState = Annotation.Root({
  companyId: Annotation<string>,
  runId: Annotation<string>,
  noticeId: Annotation<string>,
  messages: Annotation<Message[]>({ reducer: (all, more) => all.concat(more), default: () => [] }),
  toolCount: Annotation<number>,
  answer: Annotation<string | null>,
  findings: Annotation<Findings | null>,
  reviewId: Annotation<string | null>,
});
type State = typeof AgentState.State;

export interface AgentParts { model: Model; ledger: Ledger; checkpointer: BaseCheckpointSaver; now?: () => Date }

const secondsSince = (start: number) => (performance.now() - start) / 1000;

async function noticeOf(state: State) {
  const notice = await noticeForAgent(state.noticeId);
  if (!notice) throw new Error(`notice ${state.noticeId} is gone`);
  return notice;
}

export async function firstState(companyId: string, noticeId: string, runId: string) {
  const state = { companyId, noticeId, runId };
  const notice = await noticeOf(state as State);
  return {
    ...state, toolCount: 0, answer: null, findings: null, reviewId: null,
    messages: [{ role: "user" as const, content: noticeMessage(notice, runId) }],
  };
}

// one model call is one graph step, so a saved reply is never asked for again
function readNode({ model, ledger }: AgentParts) {
  return async (state: State) => {
    const start = performance.now();
    const mustAnswer = state.toolCount >= MAX_TOOL_CALLS;
    const reply = await paidCall(model, ledger, {
      system: SYSTEM_PROMPT, messages: state.messages, tools: TOOLS, answerSchema: ANSWER_SCHEMA, mustAnswer,
    });
    await recordUsage(state.companyId, state.runId,
      { model: model.name, ...reply.usage, costUsd: reply.costUsd, seconds: secondsSince(start) });
    // an empty reply becomes "", which check refuses
    if (!reply.toolCalls.length) return { answer: reply.answer ?? "" };
    if (mustAnswer) throw new BadReply("the model kept asking for tools past the limit");
    return { messages: [{ role: "assistant" as const, toolCalls: storable(reply.toolCalls) }] };
  };
}

// every call the model made needs a reply, including the ones past the limit
async function toolsNode(state: State) {
  const start = performance.now();
  const asked = (state.messages.at(-1) as { toolCalls: ToolCall[] }).toolCalls;
  const allowed = asked.slice(0, MAX_TOOL_CALLS - state.toolCount);
  const messages: Message[] = [];
  for (const [index, call] of asked.entries()) {
    const result = index < allowed.length
      ? dataBlock(state.runId, await runTool(call.name, call.args, state.noticeId))
      : "tool call limit reached, answer now";
    messages.push({ role: "tool", toolCallId: call.id, content: result });
  }
  await recordUsage(state.companyId, state.runId,
    { seconds: secondsSince(start), toolCalls: allowed.map(({ name, args }) => ({ name, args })) });
  return { messages, toolCount: state.toolCount + allowed.length };
}

async function checkNode(state: State) {
  const { findings, dropped } = check(parseAnswer(state.answer), (await noticeOf(state)).text);
  await recordDropped(state.companyId, state.runId, dropped);
  return { findings };
}

function suggestNode({ now = () => new Date() }: AgentParts) {
  return async (state: State) => {
    const profile = await getCompany(state.companyId);
    const suggestion = suggest(state.findings!, profile, now());
    const reviewId = await createRunReview(
      state.companyId, state.runId, state.noticeId, state.findings!, suggestion);
    return { reviewId };
  };
}

// stops here until a person decides; the decision itself is already saved by the API
function waitNode(state: State) {
  interrupt({ reviewId: state.reviewId });
  return {};
}

export function buildGraph(parts: AgentParts) {
  return new StateGraph(AgentState)
    .addNode("read", readNode(parts))
    .addNode("tools", toolsNode)
    .addNode("check", checkNode)
    .addNode("suggest", suggestNode(parts))
    .addNode("wait", waitNode)
    .addEdge(START, "read")
    .addConditionalEdges("read", (state: State) => (state.answer === null ? "tools" : "check"), ["tools", "check"])
    .addEdge("tools", "read")
    .addEdge("check", "suggest")
    .addEdge("suggest", "wait")
    .addEdge("wait", END)
    .compile({ checkpointer: parts.checkpointer });
}
