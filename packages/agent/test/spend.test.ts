import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BudgetExceeded, LIMIT_USD, openLedger, paidCall } from "../src/spend.ts";
import { answer, fakeModel } from "./fake-model.ts";

const folder = () => mkdtempSync(join(tmpdir(), "bid-desk-spend-"));
const request = { system: "s", messages: [], tools: [], answerSchema: {}, mustAnswer: false };

function child(path: string, go: string) {
  const script = fileURLToPath(new URL("./spend-child.ts", import.meta.url));
  const running = spawn(process.execPath, [script, path, go]);
  let out = "";
  const ready = new Promise<void>((resolve) => running.stdout.on("data", (data) => {
    out += data;
    if (out.includes("ready")) resolve();
  }));
  const taken = new Promise<number>((resolve, reject) => running.on("close", (code) =>
    code === 0 ? resolve(Number(/taken (\d+)/.exec(out)![1])) : reject(new Error(`child exit ${code}`))));
  return { ready, taken };
}

describe("spend ledger", () => {
  it("is five dollars", () => expect(LIMIT_USD).toBe(5));

  it("refuses with no path, and with a path inside the repo", () => {
    expect(() => openLedger(undefined)).toThrow(BudgetExceeded);
    expect(() => openLedger(fileURLToPath(new URL("../ledger.json", import.meta.url)))).toThrow(/outside the repo/);
  });

  it("settles a call to its real cost", async () => {
    const ledger = openLedger(join(folder(), "spend.json"));
    const { model } = fakeModel(() => answer());
    const reply = await paidCall(model, ledger, request);
    // 1000 input at 150 and 100 output at 600 billionths
    expect(reply.costUsd).toBeCloseTo(0.00021, 10);
    expect(ledger.totalUsd()).toBeCloseTo(0.00021, 10);
  });

  it("keeps the worst case counted when the call dies", async () => {
    const path = join(folder(), "spend.json");
    const { model } = fakeModel(() => { throw new Error("connection reset"); });
    await expect(paidCall(model, openLedger(path), request)).rejects.toThrow("connection reset");
    const worst = (model.maxInputTokens(request) * 150 + 2000 * 600) / 1e9;
    expect(openLedger(path).totalUsd()).toBeCloseTo(worst, 10);
  });

  it("does not call the model when the worst case would pass the limit", async () => {
    const ledger = openLedger(join(folder(), "spend.json"), 0.0012);
    const { model, requests } = fakeModel(() => answer());
    await expect(paidCall(model, ledger, request)).rejects.toThrow(BudgetExceeded);
    expect(requests).toEqual([]);
    expect(ledger.totalUsd()).toBe(0);
  });

  it("lets two processes at once take exactly what fits", async () => {
    const dir = folder();
    const path = join(dir, "spend.json");
    const go = join(dir, "go");
    const both = [child(path, go), child(path, go)];
    await Promise.all(both.map((one) => one.ready));
    writeFileSync(go, "");
    const [first, second] = await Promise.all(both.map((one) => one.taken));
    expect(first! + second!).toBe(100);
    expect(openLedger(path, 1).totalUsd()).toBe(1);
  }, 60000);
});
