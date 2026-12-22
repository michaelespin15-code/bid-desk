import { ANSWER_SCHEMA, parseAnswer } from "../../packages/agent/src/check.ts";
import type { ModelRequest } from "../../packages/agent/src/model.ts";
import { noticeMessage, SYSTEM_PROMPT } from "../../packages/agent/src/prompt.ts";
import type { AgentNotice } from "../../packages/db/src/notices.ts";
import type { Findings } from "../../packages/shared/src/index.ts";

// the agent's rules word for word, without its closing paragraph about tools
export const ONE_PROMPT = `${SYSTEM_PROMPT.slice(0, SYSTEM_PROMPT.lastIndexOf("\n\n"))}`;

export function onePromptRequest(notice: AgentNotice, marker: string): ModelRequest {
  return {
    system: ONE_PROMPT, messages: [{ role: "user", content: noticeMessage(notice, marker) }],
    tools: [], answerSchema: ANSWER_SCHEMA, mustAnswer: false,
  };
}

// no quote check: what the model says is what gets scored
export function onePromptFindings(answer: string | null): Findings {
  const parsed = parseAnswer(answer);
  return {
    dueAt: parsed.dueAt ?? null, meeting: parsed.meeting ?? null, questionsDueAt: parsed.questionsDueAt ?? null,
    bondOrInsurance: parsed.bondOrInsurance ?? null, licenseOrExperience: parsed.licenseOrExperience ?? null,
  } as Findings;
}
