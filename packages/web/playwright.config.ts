import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const API = 3181;
const WEB = 5181;
const root = fileURLToPath(new URL("../..", import.meta.url));
const env = { PORT: String(API), WEB_PORT: String(WEB) };

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  outputDir: fileURLToPath(new URL("../../node_modules/.cache/playwright", import.meta.url)),
  // the Chrome already on the machine, so no browser is downloaded
  use: { baseURL: `http://127.0.0.1:${WEB}`, channel: "chrome", timezoneId: "America/New_York" },
  webServer: [
    {
      command: "node_modules/.bin/tsx packages/web/e2e/stack.ts", cwd: root, env,
      url: `http://127.0.0.1:${API}/api/auth/get-session`, timeout: 120_000,
    },
    {
      command: "../../node_modules/.bin/vite", cwd: fileURLToPath(new URL(".", import.meta.url)), env,
      url: `http://127.0.0.1:${WEB}`, timeout: 120_000,
    },
  ],
});
