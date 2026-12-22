import { afterAll, describe, expect, it } from "vitest";
import { openLedger } from "../../packages/agent/src/spend.ts";
import { answer, askTools, fakeModel, toolReplies } from "../../packages/agent/test/fake-model.ts";
import { newLedgerPath } from "../../packages/agent/test/setup.ts";
import { closePool } from "../../packages/db/src/index.ts";
import { loadNotices } from "../score/data.ts";
import { scoringDatabase } from "../score/database.ts";
import { agentRunner } from "../score/systems.ts";

afterAll(closePool);

describe("the agent under the scorer", () => {
  it("runs once per repeat, hides the official date and keeps tool calls and drops", async () => {
    const notice = [...loadNotices().values()].find((n) => n.officialDueAt && n.pin)!;
    const { companies } = await scoringDatabase("bid_desk_score_test", [notice], 2);
    const fake = fakeModel((request) => toolReplies(request)
      ? answer({ licenseOrExperience: { quote: "A made-up license is required." } })
      : askTools(["openNotice", { id: notice.request_id }]));
    const run = agentRunner(fake.model, openLedger(newLedgerPath()), companies);
    for (const repeat of [1, 2]) {
      const saved = await run(notice, repeat);
      expect(saved.error).toBeUndefined();
      expect(saved.findings!.licenseOrExperience).toBeNull();
      expect(saved.dropped).toMatchObject([{ field: "licenseOrExperience" }]);
      expect(saved.toolCalls).toEqual([{ name: "openNotice", args: { id: notice.request_id } }]);
      expect(saved.replies).toHaveLength(2);
      expect(saved.costUsd).toBeCloseTo(0.00042, 8);
    }
    expect(JSON.stringify(fake.requests)).not.toContain(notice.officialDueAt!.slice(0, 16));
  }, 120000);
});
