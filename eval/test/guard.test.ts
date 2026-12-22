import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openLedger } from "../../packages/agent/src/spend.ts";
import { fakeModel, answer } from "../../packages/agent/test/fake-model.ts";
import { newLedgerPath } from "../../packages/agent/test/setup.ts";
import { loadKey, loadSample } from "../score/data.ts";
import { refuseHeld } from "../score/held-guard.ts";
import { loadInputs, readSaved, runSystem, writeSummary } from "../score/run.ts";
import { onePromptRunner } from "../score/systems.ts";

function repository() {
  const repo = mkdtempSync(join(tmpdir(), "bid-desk-held-"));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  git("init", "-q");
  writeFileSync(join(repo, "prompt.ts"), "one");
  git("add", ".");
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "one");
  return { repo, head: git("rev-parse", "HEAD") };
}

describe("the held set", () => {
  it("runs from a clean tree whose HEAD is named", () => {
    const { repo, head } = repository();
    expect(() => refuseHeld(repo, head.slice(0, 7))).not.toThrow();
  });

  it("is refused without the commit, or with another one", () => {
    const { repo } = repository();
    expect(() => refuseHeld(repo, undefined)).toThrow("needs --frozen");
    expect(() => refuseHeld(repo, "0000000")).toThrow("is not HEAD");
  });

  it("is refused when the tree has a change", () => {
    const { repo, head } = repository();
    writeFileSync(join(repo, "prompt.ts"), "two");
    expect(() => refuseHeld(repo, head)).toThrow("not clean");
  });

  it("is refused once it has results", () => {
    const { repo, head } = repository();
    mkdirSync(join(repo, "eval/results/held"), { recursive: true });
    expect(() => refuseHeld(repo, head)).toThrow("run once");
  });
});

describe("a scoring run with a made-up model", () => {
  const inputs = loadInputs();
  const ids = loadSample().tune.slice(0, 5);
  const perfect = (id: string) => answer(loadKey()[id]!);

  it("saves every reply, pays through the ledger, asks nothing twice and can be scored again", async () => {
    const fake = fakeModel((request) => perfect(ids.find((id) => request.messages[0]!.role === "user"
      && request.messages[0].content.includes(`"id":"${id}"`))!));
    const ledger = openLedger(newLedgerPath());
    const dir = mkdtempSync(join(tmpdir(), "bid-desk-run-"));
    await runSystem(dir, "one-prompt", onePromptRunner(fake.model, ledger), ids, 2, inputs);
    expect(fake.requests).toHaveLength(10);
    expect(fake.requests[0]!.tools).toEqual([]);
    expect(ledger.totalUsd()).toBeCloseTo(10 * 0.00021, 8);
    await runSystem(dir, "one-prompt", onePromptRunner(fake.model, ledger), ids, 2, inputs);
    expect(fake.requests).toHaveLength(10);
    const saved = readSaved(join(dir, "one-prompt.jsonl"));
    expect(saved[0]!.replies).toHaveLength(1);
    expect(writeSummary(dir, "tune", ["one-prompt"], inputs)).toContain("answers whose quote is not in the notice: 0");
  });

  it("asks a busy service again and records a bad reply as a failed notice", async () => {
    let calls = 0;
    const fake = fakeModel(() => {
      if (++calls === 1) throw Object.assign(new Error("slow down"), { status: 429 });
      return { toolCalls: [], answer: "not json", usage: { inputTokens: 10, outputTokens: 10 } };
    });
    const ledger = openLedger(newLedgerPath());
    const saved = await onePromptRunner(fake.model, ledger)(inputs.notices.get(ids[0]!)!, 1);
    expect(calls).toBe(2);
    // the refused attempt stays counted at its worst case, on top of what the answered one cost
    expect(ledger.totalUsd()).toBeGreaterThan(2000 * 600 / 1e9);
    expect(saved).toMatchObject({ findings: null, error: "the reply is not JSON" });
  }, 20000);

  it("stops the whole run when the spending limit is reached", async () => {
    const fake = fakeModel(() => answer());
    const runner = onePromptRunner(fake.model, openLedger(newLedgerPath(), 0.000001));
    await expect(runner(inputs.notices.get(ids[0]!)!, 1)).rejects.toThrow("spending limit");
    expect(fake.requests).toHaveLength(0);
  });
});
