import type { FastifyInstance } from "fastify";
import {
  decide, getCompany, getHistory, getNotice, getReview, latestRun, listInbox, RESUME_QUEUE, runOfReview,
  type Decision, type InboxStatus,
} from "@bid-desk/db";
import { suggest, unquotedFields } from "@bid-desk/shared";
import type { JobQueue } from "./run-routes.ts";
import * as schemas from "./schemas.ts";
import { Refusal, type Guards, type Member } from "./session.ts";

type DecisionBody = Pick<Decision, "action" | "version" | "findings" | "suggestion">;
const NOT_FOUND = new Refusal(404, "not_found");

// approve keeps what is there; correct must change something, with real quotes
async function checkedDecision(member: Member, reviewId: string, body: DecisionBody): Promise<Decision> {
  const who = { userId: member.userId, userName: member.name };
  const changes = body.findings !== undefined || body.suggestion !== undefined;
  if (body.action === "approve" && changes) throw new Refusal(400, "approve_takes_no_changes");
  if (body.action === "correct" && !changes) throw new Refusal(400, "correct_needs_changes");
  if (!body.findings) return { ...body, ...who };
  const found = await getReview(member.companyId, reviewId);
  if (!found) throw NOT_FOUND;
  const fields = unquotedFields(body.findings, found.notice.text);
  if (fields.length) throw new Refusal(400, "quote_not_in_notice", { fields });
  const suggestion = body.suggestion
    ?? suggest(body.findings, await getCompany(member.companyId), new Date());
  return { ...body, ...who, suggestion };
}

// the decision is already saved, so a failure here is logged and never reaches the person
async function resumeRun(jobs: JobQueue, companyId: string, reviewId: string) {
  const runId = await runOfReview(companyId, reviewId);
  if (runId) await jobs.send(RESUME_QUEUE, { companyId, runId, reviewId });
}

export function reviewRoutes(app: FastifyInstance, guard: Guards, jobs: JobQueue) {
  app.get<{ Querystring: { status?: InboxStatus; page?: string } }>("/api/notices",
    { schema: schemas.inbox, preHandler: guard.member }, async (request) =>
      listInbox(request.member.companyId, request.query.status, Number(request.query.page ?? 1)));

  app.get<{ Params: { id: string } }>("/api/notices/:id",
    { schema: schemas.byNotice, preHandler: guard.member }, async (request) => {
      const { companyId } = request.member;
      const found = await getNotice(companyId, request.params.id);
      if (!found) throw NOT_FOUND;
      return { ...found, run: await latestRun(companyId, request.params.id) };
    });

  app.get<{ Params: { id: string } }>("/api/reviews/:id",
    { schema: schemas.byId, preHandler: guard.member }, async (request) => {
      const { companyId } = request.member;
      const found = await getReview(companyId, request.params.id);
      if (!found) throw NOT_FOUND;
      return { ...found, run: await latestRun(companyId, found.review.noticeId) };
    });

  app.post<{ Params: { id: string }; Body: DecisionBody }>("/api/reviews/:id/decision",
    { schema: schemas.decision, preHandler: guard.member }, async (request) => {
      const { id } = request.params;
      const decision = await checkedDecision(request.member, id, request.body);
      const result = await decide(request.member.companyId, id, decision);
      if (result.outcome === "missing") throw NOT_FOUND;
      if (result.outcome === "conflict") {
        const { decidedBy, version } = result;
        throw new Refusal(409, "already_decided", { decidedBy, version });
      }
      // only the first decision finds the graph waiting
      if (decision.version === 1) {
        await resumeRun(jobs, request.member.companyId, id).catch((error) => request.log.error(error));
      }
      return result.review;
    });

  app.get<{ Params: { id: string } }>("/api/reviews/:id/history",
    { schema: schemas.byId, preHandler: guard.member }, async (request) => {
      const items = await getHistory(request.member.companyId, request.params.id);
      if (!items) throw NOT_FOUND;
      return { items };
    });
}
