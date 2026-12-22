import type { FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { membershipOf, type Membership } from "@bid-desk/db";
import type { createAuth } from "./auth.ts";

export type Auth = ReturnType<typeof createAuth>["auth"];
export interface User { id: string; name: string }
export interface Member extends Membership { userId: string }

declare module "fastify" {
  interface FastifyRequest { user: User; member: Member }
}

export class Refusal extends Error {
  status: number;
  code: string;
  details: object;
  constructor(status: number, code: string, details: object = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function guards(auth: Auth) {
  async function signedIn(request: FastifyRequest) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) throw new Refusal(401, "not_signed_in");
    request.user = { id: session.user.id, name: session.user.name };
  }
  async function member(request: FastifyRequest) {
    await signedIn(request);
    const membership = await membershipOf(request.user.id);
    if (!membership) throw new Refusal(403, "no_company");
    request.member = { ...membership, userId: request.user.id };
  }
  async function owner(request: FastifyRequest) {
    await member(request);
    if (request.member.role !== "owner") throw new Refusal(403, "owner_only");
  }
  return { signedIn, member, owner };
}
export type Guards = ReturnType<typeof guards>;
