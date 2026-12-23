import type { Findings, Suggestion } from "@bid-desk/shared";
import type { ReviewStatus, RunState } from "./checklist.ts";

export interface Company {
  id: string; name: string; trades: string[]; canPostBond: boolean; licenses: string; role: "owner" | "reviewer";
}
export interface Notice {
  id: string; agency: string; title: string; category: string | null; method: string | null;
  pin: string | null; startDate: string | null; officialDueAt: string | null; text: string;
}
export interface InboxItem {
  noticeId: string; agency: string; title: string; startDate: string | null; officialDueAt: string | null;
  reviewId: string | null; status: ReviewStatus | null; suggestion: Suggestion | null; run: RunState | null;
}
export interface Inbox { items: InboxItem[]; page: number; pageSize: number; total: number }
export interface Review {
  id: string; noticeId: string; findings: Findings; suggestion: Suggestion;
  status: ReviewStatus; version: number; createdAt: string; decidedBy: string | null;
}
export interface HistoryItem {
  userName: string; action: "approve" | "correct"; at: string;
  previousFindings: Findings; previousSuggestion: Suggestion; findings: Findings; suggestion: Suggestion;
}

export class ApiError extends Error {
  status: number;
  body: { error?: string; message?: string; [key: string]: unknown };
  constructor(status: number, body: ApiError["body"]) {
    super(body.error ?? body.message ?? `request failed (${status})`);
    this.status = status;
    this.body = body;
  }
}

// every write sends JSON, {} when there is nothing to say
async function request<T>(method: "GET" | "POST" | "PUT", url: string, body?: object): Promise<T> {
  const init: RequestInit = method === "GET"
    ? { method }
    : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) };
  const response = await fetch(url, init);
  const reply = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, reply ?? {});
  return reply as T;
}

export const get = <T>(url: string) => request<T>("GET", url);
export const post = <T>(url: string, body?: object) => request<T>("POST", url, body);
export const put = <T>(url: string, body: object) => request<T>("PUT", url, body);

const PROBLEMS: Record<string, string> = {
  not_found: "That page or link does not exist, or has been used already.",
  already_in_a_company: "You already belong to a company.",
  owner_only: "Only the company owner can do that.",
  key_needed: "A new reading needs an OpenAI key and none is set on this server. Reviews already made still work.",
  queue_unavailable: "The reading service is not available. Try again in a few minutes.",
  run_live: "This notice is already being read.",
  review_exists: "This notice has already been read.",
  quote_not_in_notice: "A quoted sentence is not in the notice word for word.",
  server_error: "The server had a problem. Try again.",
  not_signed_in: "You were signed out. Reload the page to sign in again.",
};

export function problem(error: unknown): string {
  if (!(error instanceof ApiError)) return "Could not reach the server. Check your connection and try again.";
  if (error.status === 429) return "Too many tries. Wait a minute and try again.";
  if (error.status >= 500 && !error.body.error) return "The server is not answering. Try again in a moment.";
  return PROBLEMS[error.body.error ?? ""] ?? error.body.message ?? `The request failed (${error.status}).`;
}
