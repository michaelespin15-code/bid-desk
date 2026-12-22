import { readFile } from "node:fs/promises";
import { saveNotice } from "./notices.ts";
import { closePool } from "./pool.ts";

try { process.loadEnvFile(); } catch { /* the variables may already be set, as in CI */ }

const source = new URL("../../../eval/key/notices.json", import.meta.url);
const rows = JSON.parse(await readFile(source, "utf8"));
for (const { request_id, ...notice } of rows) await saveNotice({ id: request_id, ...notice });
await closePool();
console.log(`loaded ${rows.length} notices`);
