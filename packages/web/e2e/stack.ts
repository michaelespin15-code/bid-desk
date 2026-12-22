// the API and a worker with a stand-in model, on their own database, for the browser tests
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { freshDatabase } from "../../../test-support/database.ts";
import { openLedger, startWorker } from "../../agent/src/index.ts";
import { answer, fakeModel } from "../../agent/test/fake-model.ts";
import { buildApp } from "../../api/src/app.ts";
import { saveNotice } from "../../db/src/index.ts";
import { NOTICES, REPLIES } from "./notices.ts";

const urls = await freshDatabase("bid_desk_e2e");
for (const notice of NOTICES) await saveNotice(notice);

const { model } = fakeModel(async (request) => {
  const sent = JSON.stringify(request.messages[0]);
  const id = NOTICES.find((notice) => sent.includes(notice.pin))!.id;
  // long enough for the page to show that it is reading
  await new Promise((resolve) => setTimeout(resolve, 5000));
  if (id === "fail-1") return { ...answer(), answer: "not json" };
  return answer(REPLIES[id]);
});
const ledger = openLedger(join(mkdtempSync(join(tmpdir(), "bid-desk-e2e-")), "spend.json"));
await startWorker({ model, ledger, agentUrl: urls.agentUrl, pollSeconds: 0.5 });

const app = await buildApp({
  databaseUrl: urls.authUrl, secret: "e".repeat(40), origin: `http://127.0.0.1:${process.env.WEB_PORT}`,
});
await app.listen({ host: "127.0.0.1", port: Number(process.env.PORT) });
