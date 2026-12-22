import { withCompany } from "./scope.ts";

// returns null when a run for this notice is already queued or running
export async function startRun(companyId: string, noticeId: string): Promise<string | null> {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query(
      `insert into run (company_id, notice_id) values ($1, $2)
       on conflict (company_id, notice_id) where status in ('queued', 'running') do nothing
       returning id`,
      [companyId, noticeId]);
    return rows[0]?.id ?? null;
  });
}
