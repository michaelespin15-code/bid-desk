import { closePool } from "@bid-desk/db";
import { buildApp } from "./app.ts";
import { settingsFromEnv } from "./settings.ts";

const app = await buildApp(settingsFromEnv(), true);
await app.listen({ host: "127.0.0.1", port: Number(process.env.PORT ?? 3000) });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await app.close();
    await closePool();
  });
}
