import type { FastifyInstance } from "fastify";
import { failRun, hasReview, noticeForAgent, RUN_QUEUE, startRun } from "@bid-desk/db";
import * as schemas from "./schemas.ts";
import { Refusal, type Guards } from "./session.ts";

export interface JobQueue { send(name: string, data: object): Promise<string | null> }

// a run that never reached the queue would block the notice for good, so it is failed here
async function enqueue(jobs: JobQueue, companyId: string, noticeId: string, runId: string) {
  try {
    if (await jobs.send(RUN_QUEUE, { companyId, noticeId, runId })) return;
    throw new Error("the queue did not take the job");
  } catch (error) {
    await failRun(companyId, runId, "could not be queued");
    console.error(`could not queue run ${runId}: ${(error as Error).message}`);
    throw new Refusal(503, "queue_unavailable");
  }
}

export function runRoutes(app: FastifyInstance, guard: Guards, jobs: JobQueue, newReadings: boolean) {
  app.post<{ Params: { id: string } }>("/api/notices/:id/run",
    { schema: schemas.byNotice, preHandler: guard.member }, async (request, reply) => {
      const { companyId } = request.member;
      const noticeId = request.params.id;
      if (!(await noticeForAgent(noticeId))) throw new Refusal(404, "not_found");
      if (!newReadings) throw new Refusal(503, "key_needed");
      const runId = await startRun(companyId, noticeId);
      if (!runId) {
        throw new Refusal(409, (await hasReview(companyId, noticeId)) ? "review_exists" : "run_live");
      }
      await enqueue(jobs, companyId, noticeId, runId);
      return reply.status(202).send({ runId });
    });
}
