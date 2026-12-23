import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const cli = fileURLToPath(new URL("../src/worker-cli.ts", import.meta.url));

it("without a key the worker says so and stops cleanly", () => {
  const env = { ...process.env, OPENAI_API_KEY: "", BID_DESK_LEDGER: "" };
  const said = execFileSync(process.execPath, [cli], { env, encoding: "utf8", timeout: 60_000 });
  expect(said).toContain("no OPENAI_API_KEY");
});
