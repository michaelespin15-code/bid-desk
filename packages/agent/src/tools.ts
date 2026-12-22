import { noticeForAgent, relatedNotices } from "@bid-desk/db";
import type { ToolSpec } from "./model.ts";

export const MAX_TOOL_CALLS = 6;
const TEXT_LIMIT = 6000;

const oneString = (name: string) => ({
  type: "object", additionalProperties: false, required: [name], properties: { [name]: { type: "string" } },
});

export const TOOLS: ToolSpec[] = [
  { name: "findRelated", description: "Other notices with the same contract number (pin), newest first.",
    parameters: oneString("pin") },
  { name: "openNotice", description: "The text of one notice by its id.", parameters: oneString("id") },
];

// both read through the agent's view of a notice, which has no official due date
export async function runTool(name: string, args: Record<string, unknown>, reviewedId: string): Promise<string> {
  if (name === "findRelated" && typeof args.pin === "string") {
    const found = await relatedNotices(args.pin, reviewedId);
    return JSON.stringify(found.map(({ id, agency, title, startDate }) => ({ id, agency, title, startDate })));
  }
  if (name === "openNotice" && typeof args.id === "string") {
    const notice = await noticeForAgent(args.id);
    return notice ? JSON.stringify({ ...notice, text: notice.text.slice(0, TEXT_LIMIT) }) : "no notice with that id";
  }
  return "no such tool, or a missing argument";
}
