import type { Findings, Suggestion } from "@bid-desk/shared";
import type { Notice, ReviewStatus } from "./notices.ts";
import { withCompany, type Tx } from "./scope.ts";

export interface Review {
  id: string; noticeId: string; findings: Findings; suggestion: Suggestion;
  status: ReviewStatus; version: number; createdAt: Date; decidedBy: string | null;
}
export interface NewReview { noticeId: string; runId: string | null; findings: Findings; suggestion: Suggestion }
export interface Decision {
  userId: string; userName: string; action: "approve" | "correct"; version: number;
  findings?: Findings; suggestion?: Suggestion;
}
export type DecisionResult =
  | { outcome: "saved"; review: Review }
  | { outcome: "conflict"; decidedBy: string | null; version: number }
  | { outcome: "missing" };

const REVIEW = `select r.id, r.notice_id as "noticeId", r.findings, r.suggestion, r.status, r.version,
  r.created_at as "createdAt",
  (select d.user_name from decision d where d.review_id = r.id order by d.from_version desc limit 1)
    as "decidedBy"
  from review r where r.id = $1`;

async function readReview(tx: Tx, reviewId: string): Promise<Review | null> {
  const { rows } = await tx.query(REVIEW, [reviewId]);
  return rows[0] ?? null;
}

export async function createReview(companyId: string, review: NewReview): Promise<string> {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query(
      `insert into review (company_id, notice_id, run_id, findings, suggestion)
       values ($1, $2, $3, $4, $5) returning id`,
      [companyId, review.noticeId, review.runId, review.findings, review.suggestion]);
    return rows[0].id as string;
  });
}

export async function getReview(companyId: string, reviewId: string) {
  return withCompany(companyId, async (tx) => {
    const review = await readReview(tx, reviewId);
    if (!review) return null;
    const { rows } = await tx.query(
      `select id, agency, title, category, method, pin, start_date::text as "startDate",
              official_due_at as "officialDueAt", text from notice where id = $1`,
      [review.noticeId]);
    return { review, notice: rows[0] as Notice };
  });
}

export async function decide(companyId: string, reviewId: string, decision: Decision): Promise<DecisionResult> {
  return withCompany(companyId, async (tx) => {
    // the row lock makes a second decider wait here and then see the new version
    const locked = await tx.query("select version from review where id = $1 for update", [reviewId]);
    if (!locked.rows[0]) return { outcome: "missing" };
    const before = (await readReview(tx, reviewId))!;
    if (before.version !== decision.version) {
      return { outcome: "conflict", decidedBy: before.decidedBy, version: before.version };
    }
    const findings = decision.findings ?? before.findings;
    const suggestion = decision.suggestion ?? before.suggestion;
    await tx.query(
      `insert into decision (company_id, review_id, user_id, user_name, action, from_version,
         previous_findings, previous_suggestion, findings, suggestion)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [companyId, reviewId, decision.userId, decision.userName, decision.action, before.version,
        before.findings, before.suggestion, findings, suggestion]);
    await tx.query(
      "update review set findings = $2, suggestion = $3, status = $4, version = version + 1 where id = $1",
      [reviewId, findings, suggestion, decision.action === "approve" ? "approved" : "corrected"]);
    return { outcome: "saved", review: (await readReview(tx, reviewId))! };
  });
}

export async function getHistory(companyId: string, reviewId: string) {
  return withCompany(companyId, async (tx) => {
    if (!(await readReview(tx, reviewId))) return null;
    const { rows } = await tx.query(
      `select user_name as "userName", action, created_at as "at",
              previous_findings as "previousFindings", previous_suggestion as "previousSuggestion",
              findings, suggestion
       from decision where review_id = $1 order by from_version`,
      [reviewId]);
    return rows;
  });
}
