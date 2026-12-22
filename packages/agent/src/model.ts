import type OpenAI from "openai";

export interface ToolCall { id: string; name: string; args: Record<string, unknown> }
export interface ToolSpec { name: string; description: string; parameters: object }
export type Message =
  | { role: "user"; content: string }
  | { role: "assistant"; toolCalls: ToolCall[] }
  | { role: "tool"; toolCallId: string; content: string };
export interface ModelRequest {
  system: string; messages: Message[]; tools: ToolSpec[]; answerSchema: object; mustAnswer: boolean;
}
export interface Usage { inputTokens: number; outputTokens: number }
export interface ModelReply { toolCalls: ToolCall[]; answer: string | null; usage: Usage }
export interface Model {
  name: string;
  // nanodollars (billionths) per token
  price: { input: number; output: number };
  maxOutputTokens: number;
  maxInputTokens(request: ModelRequest): number;
  call(request: ModelRequest): Promise<ModelReply>;
}

// read on 2026-12-22 from developers.openai.com/api/docs/pricing, standard tier
export const PRICES = {
  "gpt-4o-mini": { input: 150, output: 600 },
};
const MODEL = "gpt-4o-mini";
const MAX_OUTPUT_TOKENS = 2000;

type Body = OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming;
export interface ChatClient {
  chat: { completions: { create(body: Body): PromiseLike<OpenAI.Chat.Completions.ChatCompletion> } };
}

function toOpenAiMessage(message: Message): OpenAI.Chat.Completions.ChatCompletionMessageParam {
  if (message.role === "user") return message;
  if (message.role === "tool") return { role: "tool", tool_call_id: message.toolCallId, content: message.content };
  return {
    role: "assistant",
    tool_calls: message.toolCalls.map(({ id, name, args }) =>
      ({ id, type: "function", function: { name, arguments: JSON.stringify(args) } })),
  };
}

export function requestBody(request: ModelRequest): Body {
  return {
    model: MODEL,
    temperature: 0,
    max_completion_tokens: MAX_OUTPUT_TOKENS,
    messages: [{ role: "system", content: request.system }, ...request.messages.map(toOpenAiMessage)],
    response_format: { type: "json_schema", json_schema: { name: "findings", strict: true, schema: request.answerSchema as Record<string, unknown> } },
    ...(request.tools.length ? {
      tools: request.tools.map((tool) => ({
        type: "function" as const,
        function: { ...tool, strict: true, parameters: tool.parameters as Record<string, unknown> },
      })),
      tool_choice: request.mustAnswer ? "none" as const : "auto" as const,
      // several calls in one reply can escape the strict schema on this model
      parallel_tool_calls: false,
    } : {}),
  };
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

// the client must be built with maxRetries 0: one reservation in the spend ledger covers one request
export function openAiModel(client: ChatClient): Model {
  return {
    name: MODEL,
    price: PRICES[MODEL],
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    // a token is at least one byte, so the byte count can only be too high
    maxInputTokens: (request) => Buffer.byteLength(JSON.stringify(requestBody(request))) + 500,
    async call(request) {
      const completion = await client.chat.completions.create(requestBody(request));
      const message = completion.choices[0]?.message;
      const toolCalls = (message?.tool_calls ?? []).flatMap((call) => call.type === "function"
        ? [{ id: call.id, name: call.function.name, args: parseArgs(call.function.arguments) }]
        : []);
      return {
        toolCalls,
        answer: message?.content ?? null,
        usage: {
          inputTokens: completion.usage?.prompt_tokens ?? 0,
          outputTokens: completion.usage?.completion_tokens ?? 0,
        },
      };
    },
  };
}
