import type { Model, ModelReply, ModelRequest, ToolCall } from "../src/index.ts";

export const USAGE = { inputTokens: 1000, outputTokens: 100 };
export const NOTHING = {
  dueAt: null, meeting: null, questionsDueAt: null, bondOrInsurance: null, licenseOrExperience: null,
};

export const answer = (fields: object = {}): ModelReply =>
  ({ toolCalls: [], answer: JSON.stringify({ ...NOTHING, ...fields }), usage: USAGE });

export const askTools = (...calls: [string, object][]): ModelReply => ({
  toolCalls: calls.map(([name, args], i): ToolCall => ({ id: `call-${name}-${i}`, name, args: args as ToolCall["args"] })),
  answer: null, usage: USAGE,
});

export function fakeModel(reply: (request: ModelRequest) => ModelReply | Promise<ModelReply>) {
  const requests: ModelRequest[] = [];
  const model: Model = {
    name: "fake", price: { input: 150, output: 600 }, maxOutputTokens: 2000,
    maxInputTokens: (request) => JSON.stringify(request).length,
    async call(request) {
      requests.push(structuredClone(request));
      return reply(request);
    },
  };
  return { model, requests };
}

export const toolReplies = (request: ModelRequest) => request.messages.filter((m) => m.role === "tool").length;
