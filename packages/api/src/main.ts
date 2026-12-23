import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { closePool } from "@bid-desk/db";
import { buildApp } from "./app.ts";
import { settingsFromEnv } from "./settings.ts";

const built = fileURLToPath(new URL("../../web/dist", import.meta.url));
const app = await buildApp(settingsFromEnv(), true, undefined, {
  pageDir: existsSync(built) ? built : undefined,
  // compose sets this to nothing when there is no OpenAI key; unset means on
  newReadings: process.env.NEW_READINGS !== "",
});
// only a container, where the published port is what limits access, should listen wider
await app.listen({ host: process.env.HOST ?? "127.0.0.1", port: Number(process.env.PORT ?? 3000) });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await app.close();
    await closePool();
  });
}
