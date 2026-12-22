import { connect, freshDatabase } from "../../test-support/database.ts";
import { createCompany } from "../../packages/db/src/company.ts";
import { saveNotice } from "../../packages/db/src/notices.ts";
import { closePool } from "../../packages/db/src/pool.ts";
import { agentView, type KeyNotice } from "./data.ts";

// a database of its own, holding every notice (the tools may open any) and no official due date
export async function scoringDatabase(name: string, notices: Iterable<KeyNotice>, repeats: number) {
  const urls = await freshDatabase(name);
  for (const notice of notices) await saveNotice({ ...agentView(notice), officialDueAt: null });
  const companies: string[] = [];
  const auth = await connect(urls.authUrl);
  for (let repeat = 1; repeat <= repeats; repeat++) {
    const user = `score-${repeat}`;
    await auth.query(
      `insert into "user" (id, name, email, "emailVerified", "updatedAt") values ($1, 'Score', $2, false, now())`,
      [user, `${user}@example.com`]);
    companies.push(await createCompany(user, "Score", `Repeat ${repeat}`));
  }
  await auth.end();
  return { companies, close: closePool };
}
