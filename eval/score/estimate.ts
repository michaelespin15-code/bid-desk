import { randomUUID } from "node:crypto";
import { ANSWER_SCHEMA } from "../../packages/agent/src/check.ts";
import { PRICES } from "../../packages/agent/src/model.ts";
import { TOOLS } from "../../packages/agent/src/tools.ts";
import { agentView, type KeyNotice } from "./data.ts";
import { onePromptRequest } from "./one-prompt.ts";

// about four characters a token; the agent is assumed to make 2.5 calls a notice, carrying what it read
const AGENT_CALLS = 2.5;
const OUTPUT_TOKENS = 300;

export function estimateUsd(notices: KeyNotice[], runs: number) {
  const price = PRICES["gpt-4o-mini"];
  const extra = JSON.stringify([ANSWER_SCHEMA, TOOLS]).length;
  const inputs = notices.map((notice) => {
    const request = onePromptRequest(agentView(notice), randomUUID());
    return (request.system.length + request.messages.reduce((n, m) => n + JSON.stringify(m).length, 0) + extra) / 4;
  });
  const calls = (tokens: number) => tokens * price.input + OUTPUT_TOKENS * price.output;
  const perRun = inputs.reduce((sum, tokens) => sum + calls(tokens) * (1 + AGENT_CALLS), 0);
  return (perRun * runs) / 1e9;
}
