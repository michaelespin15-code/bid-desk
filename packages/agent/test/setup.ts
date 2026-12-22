import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCompany, saveNotice, type Notice } from "../../db/src/index.ts";
import { connect } from "../../../test-support/database.ts";

export const newLedgerPath = () => join(mkdtempSync(join(tmpdir(), "bid-desk-agent-")), "spend.json");

export async function addNotice(id: string, text: string, more: Partial<Notice> = {}) {
  await saveNotice({
    id, agency: "Parks", title: `Notice ${id}`, category: null, method: null, pin: `pin-${id}`,
    startDate: "2030-01-01", officialDueAt: "2099-09-09T09:09", text, ...more,
  });
}

let users = 0;
export async function addCompany(authUrl: string) {
  const id = `user-${process.pid}-${++users}`;
  const auth = await connect(authUrl);
  await auth.query(
    `insert into "user" (id, name, email, "emailVerified", "updatedAt") values ($1, 'Test', $2, false, now())`,
    [id, `${id}@example.com`]);
  await auth.end();
  return createCompany(id, "Test", `Company ${id}`);
}

export async function eventually<T>(read: () => Promise<T>, done: (value: T) => boolean, seconds = 40): Promise<T> {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const value = await read();
    if (done(value)) return value;
    if (Date.now() > deadline) throw new Error(`still ${JSON.stringify(value)} after ${seconds} s`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
