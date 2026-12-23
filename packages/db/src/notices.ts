import { appPool } from "./pool.ts";
import { withCompany } from "./scope.ts";

export interface Notice {
  id: string; agency: string; title: string; category: string | null; method: string | null;
  pin: string | null; startDate: string | null; officialDueAt: string | null; text: string;
}
export type ReviewStatus = "pending" | "approved" | "corrected";
export type InboxStatus = ReviewStatus | "none";
export const PAGE_SIZE = 20;

// notices are public City Record text, shared by every company
export async function saveNotice(notice: Notice): Promise<void> {
  await appPool().query(
    `insert into notice (id, agency, title, category, method, pin, start_date, official_due_at, text)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (id) do update set agency = excluded.agency, title = excluded.title,
       category = excluded.category, method = excluded.method, pin = excluded.pin,
       start_date = excluded.start_date, official_due_at = excluded.official_due_at, text = excluded.text`,
    [notice.id, notice.agency, notice.title, notice.category, notice.method, notice.pin,
      notice.startDate, notice.officialDueAt, notice.text]);
}

// what the agent may read: everything but the official due date, which scoring checks it against
export type AgentNotice = Omit<Notice, "officialDueAt">;

const FOR_AGENT = `select id, agency, title, category, method, pin, start_date::text as "startDate", text
  from notice`;

export async function noticeForAgent(id: string): Promise<AgentNotice | null> {
  const { rows } = await appPool().query(`${FOR_AGENT} where id = $1`, [id]);
  return rows[0] ?? null;
}

export async function relatedNotices(pin: string, exceptId: string): Promise<AgentNotice[]> {
  const { rows } = await appPool().query(
    `${FOR_AGENT} where pin = $1 and id <> $2 order by start_date desc nulls last, id limit 10`,
    [pin, exceptId]);
  return rows;
}

export async function getNotice(companyId: string, noticeId: string) {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query(
      `select id, agency, title, category, method, pin, start_date::text as "startDate",
              official_due_at as "officialDueAt", text,
              (select id from review where company_id = $1 and notice_id = $2) as "reviewId"
       from notice where id = $2`,
      [companyId, noticeId]);
    if (!rows[0]) return null;
    const { reviewId, ...notice } = rows[0];
    return { notice: notice as Notice, reviewId: reviewId as string | null };
  });
}

export async function listInbox(companyId: string, status: InboxStatus | undefined, page: number) {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query(
      `select n.id as "noticeId", n.agency, n.title, n.start_date::text as "startDate",
              n.official_due_at as "officialDueAt", r.id as "reviewId", r.status, r.suggestion,
              last.run, count(*) over()::int as total
       from notice n left join review r on r.notice_id = n.id and r.company_id = $1
       left join lateral (
         select json_build_object('status', status, 'error', error) as run from run
         where company_id = $1 and notice_id = n.id order by created_at desc limit 1
       ) last on true
       where $2::text is null or coalesce(r.status, 'none') = $2
       order by n.start_date desc nulls last, n.id
       limit $3 offset $4`,
      [companyId, status ?? null, PAGE_SIZE, (page - 1) * PAGE_SIZE]);
    const total: number = rows[0]?.total ?? 0;
    for (const row of rows) delete row.total;
    return { items: rows, page, pageSize: PAGE_SIZE, total };
  });
}
