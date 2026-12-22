import { readFileSync } from "node:fs";
import type { Findings } from "../../packages/shared/src/index.ts";

export type SetName = "tune" | "held";
export interface KeyNotice {
  request_id: string; agency: string; title: string; category: string | null; method: string | null;
  pin: string | null; startDate: string | null; officialDueAt: string | null; text: string;
}
export interface Accept {
  meetingDate: Record<string, string[]>;
  licenseQuote: Record<string, string[]>;
}

// every system reads a notice without the official due date, which scoring checks the answers against
export function agentView({ request_id, ...rest }: KeyNotice): Omit<KeyNotice, "request_id" | "officialDueAt"> & { id: string } {
  const view: Partial<typeof rest> = { ...rest };
  delete view.officialDueAt;
  return { id: request_id, ...(view as Omit<typeof rest, "officialDueAt">) };
}

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as T;

export const loadSample = () => read<Record<SetName, string[]>>("../key/sample.json");
export const loadKey = () => read<Record<string, Findings>>("../key/key.json");
export const loadAccept = () => read<Accept>("../accept.json");
export const loadNotices = () =>
  new Map(read<KeyNotice[]>("../key/notices.json").map((notice) => [notice.request_id, notice]));
export const loadResembling = () => read<{ resembling: string[] }>("../resembles.json").resembling;
