import { randomUUID } from "node:crypto";
import type { CompanyProfile } from "@bid-desk/shared";
import { withCompany, withInvite, withUser, type Tx } from "./scope.ts";

export type Role = "owner" | "reviewer";
export interface Membership { companyId: string; role: Role; name: string }
export interface Company extends CompanyProfile { id: string; name: string }

export async function membershipOf(userId: string): Promise<Membership | null> {
  return withUser(userId, async (tx) => {
    const { rows } = await tx.query(
      `select company_id as "companyId", role, name from member where user_id = $1`, [userId]);
    return rows[0] ?? null;
  });
}

async function addMember(tx: Tx, companyId: string, userId: string, name: string, role: Role) {
  await tx.query("insert into member (user_id, company_id, role, name) values ($1, $2, $3, $4)",
    [userId, companyId, role, name]);
}

export async function createCompany(userId: string, userName: string, companyName: string): Promise<string> {
  const companyId = randomUUID();
  await withCompany(companyId, async (tx) => {
    await tx.query("insert into company (id, name) values ($1, $2)", [companyId, companyName]);
    await addMember(tx, companyId, userId, userName, "owner");
  });
  return companyId;
}

export async function getCompany(companyId: string): Promise<Company> {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query(
      `select id, name, trades, can_post_bond as "canPostBond", licenses from company where id = $1`,
      [companyId]);
    return rows[0];
  });
}

export async function updateCompany(companyId: string, profile: CompanyProfile & { name?: string }) {
  await withCompany(companyId, (tx) =>
    tx.query(
      `update company set name = coalesce($2, name), trades = $3, can_post_bond = $4, licenses = $5
       where id = $1`,
      [companyId, profile.name ?? null, profile.trades, profile.canPostBond, profile.licenses]));
}

export async function createInvite(companyId: string, createdBy: string, role: Role) {
  return withCompany(companyId, async (tx) => {
    const { rows } = await tx.query(
      `insert into invite (company_id, role, created_by, expires_at)
       values ($1, $2, $3, now() + interval '7 days') returning id, expires_at as "expiresAt"`,
      [companyId, role, createdBy]);
    return rows[0] as { id: string; expiresAt: Date };
  });
}

// false when the link is unknown, used or expired
export async function acceptInvite(inviteId: string, userId: string, userName: string): Promise<boolean> {
  const invite = await withInvite(inviteId, async (tx) => {
    const { rows } = await tx.query(
      `select company_id as "companyId" from invite where id = $1`, [inviteId]);
    return rows[0] as { companyId: string } | undefined;
  });
  if (!invite) return false;
  return withCompany(invite.companyId, async (tx) => {
    // one statement decides who used the link, so two people cannot both join with it
    const { rows } = await tx.query(
      `update invite set used_at = now()
       where id = $1 and used_at is null and expires_at > now() returning role`,
      [inviteId]);
    if (!rows[0]) return false;
    await addMember(tx, invite.companyId, userId, userName, rows[0].role);
    return true;
  });
}
