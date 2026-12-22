import type { FastifyInstance } from "fastify";
import {
  acceptInvite, createCompany, createInvite, getCompany, membershipOf, updateCompany, type Role,
} from "@bid-desk/db";
import type { CompanyProfile } from "@bid-desk/shared";
import * as schemas from "./schemas.ts";
import { Refusal, type Guards } from "./session.ts";

const ALREADY = new Refusal(409, "already_in_a_company");

// the unique key on member catches two requests arriving together
async function joinOnce<T>(userId: string, join: () => Promise<T>): Promise<T> {
  if (await membershipOf(userId)) throw ALREADY;
  try {
    return await join();
  } catch (error) {
    throw (error as { code?: string }).code === "23505" ? ALREADY : error;
  }
}

export function companyRoutes(app: FastifyInstance, guard: Guards, origin: string) {
  // every route that returns the company also says what the caller is in it
  async function companyFor(userId: string) {
    const { companyId, role } = (await membershipOf(userId))!;
    return { ...(await getCompany(companyId)), role };
  }

  app.post<{ Body: { name: string } }>("/api/company",
    { schema: schemas.newCompany, preHandler: guard.signedIn }, async (request, reply) => {
      const { id, name } = request.user;
      await joinOnce(id, () => createCompany(id, name, request.body.name));
      return reply.status(201).send(await companyFor(id));
    });

  app.get("/api/company", { preHandler: guard.member }, async (request) => companyFor(request.member.userId));

  app.put<{ Body: CompanyProfile & { name?: string } }>("/api/company",
    { schema: schemas.profile, preHandler: guard.owner }, async (request) => {
      await updateCompany(request.member.companyId, request.body);
      return companyFor(request.member.userId);
    });

  app.post<{ Body: { role: Role } }>("/api/company/invites",
    { schema: schemas.invite, preHandler: guard.owner }, async (request, reply) => {
      const { companyId, userId } = request.member;
      const invite = await createInvite(companyId, userId, request.body.role);
      return reply.status(201).send({ link: `${origin}/invite/${invite.id}`, expiresAt: invite.expiresAt });
    });

  app.post<{ Params: { id: string } }>("/api/company/invites/:id/accept",
    { schema: schemas.byId, preHandler: guard.signedIn }, async (request) => {
      const { id, name } = request.user;
      const joined = await joinOnce(id, () => acceptInvite(request.params.id, id, name));
      if (!joined) throw new Refusal(404, "not_found");
      return companyFor(id);
    });
}
