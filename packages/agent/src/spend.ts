import { randomUUID } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Model, ModelReply, ModelRequest } from "./model.ts";

export const LIMIT_USD = 5;
const NANO = 1e9;
const REPO = fileURLToPath(new URL("../../../", import.meta.url));

export class BudgetExceeded extends Error {}

// one line per event, only ever appended, so processes need no lock: the order of the lines in the
// file decides who got in, and every reader works out the same answer from it
type Line = { id: string; reserve: number } | { id: string; settle: number };

function readLines(path: string): Line[] {
  return readFileSync(path, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as Line);
}

function replay(lines: Line[], limit: number) {
  const counted = new Map<string, number>();
  let total = 0;
  for (const line of lines) {
    if ("reserve" in line) {
      if (total + line.reserve > limit) continue;
      counted.set(line.id, line.reserve);
      total += line.reserve;
    } else {
      total += line.settle - (counted.get(line.id) ?? 0);
      counted.set(line.id, line.settle);
    }
  }
  return { counted, total };
}

const append = (path: string, line: Line) => appendFileSync(path, `${JSON.stringify(line)}\n`);

export function openLedger(path: string | undefined, limitUsd = LIMIT_USD) {
  if (!path) throw new BudgetExceeded("BID_DESK_LEDGER is not set, so no paid call is allowed");
  const file = resolve(path);
  if (file.startsWith(resolve(REPO) + sep)) throw new BudgetExceeded("the spend ledger must be outside the repo");
  const limit = Math.round(limitUsd * NANO);
  appendFileSync(file, "");
  return {
    // amounts are whole nanodollars, so no rounding can creep in
    reserve(amount: number): string {
      const id = randomUUID();
      append(file, { id, reserve: amount });
      if (replay(readLines(file), limit).counted.has(id)) return id;
      throw new BudgetExceeded(`the ${limitUsd} dollar spending limit would be passed`);
    },
    settle(id: string, amount: number) {
      append(file, { id, settle: amount });
    },
    totalUsd: () => replay(readLines(file), limit).total / NANO,
  };
}
export type Ledger = ReturnType<typeof openLedger>;

export interface PaidReply extends ModelReply { costUsd: number }

// if the call throws or the process dies, the worst case stays counted
export async function paidCall(model: Model, ledger: Ledger, request: ModelRequest): Promise<PaidReply> {
  const worst = model.maxInputTokens(request) * model.price.input + model.maxOutputTokens * model.price.output;
  const id = ledger.reserve(worst);
  const reply = await model.call(request);
  const { inputTokens, outputTokens } = reply.usage;
  const reported = inputTokens * model.price.input + outputTokens * model.price.output;
  // a reply with no token counts cannot be priced, so it keeps the worst case
  const cost = inputTokens > 0 ? reported : worst;
  ledger.settle(id, cost);
  return { ...reply, costUsd: cost / NANO };
}
