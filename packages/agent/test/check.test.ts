import { describe, expect, it } from "vitest";
import { BadReply, check, parseAnswer } from "../src/check.ts";
import { openAiModel, requestBody, type ChatClient } from "../src/model.ts";
import { ANSWER_SCHEMA } from "../src/check.ts";
import { NOTHING } from "./fake-model.ts";

const TEXT = "Bids are due August 25, 2026 at 1:00 PM.\nA mandatory site visit will be held. A bid bond is required.";

describe("check", () => {
  it("drops a quote that differs from the notice by one word", () => {
    const claim = { quote: "A bid bond is requested." };
    const { findings, dropped } = check({ ...NOTHING, bondOrInsurance: claim }, TEXT);
    expect(findings.bondOrInsurance).toBeNull();
    expect(dropped).toEqual([{ field: "bondOrInsurance", reason: "quote not in notice", value: claim }]);
  });

  it("keeps a quote that runs over a line break", () => {
    const dueAt = { at: "2026-08-25T13:00", quote: "1:00 PM. A mandatory site visit" };
    expect(check({ ...NOTHING, dueAt }, TEXT).findings.dueAt).toEqual(dueAt);
  });

  it("drops a date that is not a day, and keeps the meeting without it", () => {
    const quote = "A mandatory site visit will be held.";
    const { findings, dropped } = check({
      ...NOTHING, dueAt: { at: "2026-02-30", quote }, questionsDueAt: { at: "soon", quote },
      meeting: { mandatory: "yes", at: "Aug 3", quote },
    }, TEXT);
    expect(findings.dueAt).toBeNull();
    expect(findings.questionsDueAt).toBeNull();
    expect(findings.meeting).toEqual({ mandatory: "yes", at: null, quote });
    expect(dropped.map((d) => d.field)).toEqual(["dueAt", "questionsDueAt", "meeting.at"]);
  });

  it("drops a finding of the wrong shape and refuses a reply that is not an object", () => {
    const { findings, dropped } = check({ bondOrInsurance: "yes", meeting: { quote: "A bid bond" } }, TEXT);
    expect(findings).toEqual(NOTHING);
    expect(dropped.map((d) => d.reason)).toEqual(["malformed", "malformed"]);
    for (const reply of ["", "sorry", "[]", "null", null]) expect(() => parseAnswer(reply)).toThrow(BadReply);
  });
});

describe("OpenAI request", () => {
  const request = {
    system: "rules", answerSchema: ANSWER_SCHEMA, mustAnswer: true,
    tools: [{ name: "openNotice", description: "d", parameters: { type: "object" } }],
    messages: [
      { role: "user" as const, content: "notice" },
      { role: "assistant" as const, toolCalls: [{ id: "a", name: "openNotice", args: { id: "1" } }] },
      { role: "tool" as const, toolCallId: "a", content: "text" },
    ],
  };

  it("asks gpt-4o-mini at temperature 0 for the findings shape, with no more tools when it must answer", () => {
    const body = requestBody(request);
    expect(body).toMatchObject({ model: "gpt-4o-mini", temperature: 0, max_completion_tokens: 2000, tool_choice: "none", parallel_tool_calls: false });
    expect(body.response_format).toMatchObject({ json_schema: { strict: true } });
    expect(body.messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "tool"]);
  });

  it("reads tool calls and token counts from the reply, through a stand-in client", async () => {
    const client: ChatClient = { chat: { completions: { create: async () => ({
      choices: [{ message: { content: null, tool_calls: [
        { id: "x", type: "function", function: { name: "findRelated", arguments: "{\"pin\":\"P1\"}" } }] } }],
      usage: { prompt_tokens: 40, completion_tokens: 5 },
    }) as never } } };
    const reply = await openAiModel(client).call(request);
    expect(reply.toolCalls).toEqual([{ id: "x", name: "findRelated", args: { pin: "P1" } }]);
    expect(reply.usage).toEqual({ inputTokens: 40, outputTokens: 5 });
    expect(openAiModel(client).maxInputTokens(request)).toBeGreaterThan(Buffer.byteLength(JSON.stringify(requestBody(request))));
  });
});

it("drops zero seconds from a time, and nothing else", () => {
  const answer = parseAnswer(JSON.stringify({ dueAt: { at: "2030-03-03T14:00:00" }, meeting: { at: "2030-03-01T10:00:30" } }));
  expect(answer).toMatchObject({ dueAt: { at: "2030-03-03T14:00" }, meeting: { at: "2030-03-01T10:00:30" } });
});
