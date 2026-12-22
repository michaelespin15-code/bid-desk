import type pg from "pg";
import { appPool } from "./pool.ts";

export type Tx = pg.PoolClient;
type Setting = "app.company_id" | "app.user_id" | "app.invite_id";

async function withSetting<T>(setting: Setting, value: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const tx = await appPool().connect();
  try {
    await tx.query("begin");
    // true: the setting ends with the transaction, so a pooled connection carries nothing over
    await tx.query("select set_config($1, $2, true)", [setting, value]);
    const result = await fn(tx);
    await tx.query("commit");
    return result;
  } catch (error) {
    await tx.query("rollback");
    throw error;
  } finally {
    tx.release();
  }
}

export const withCompany = <T>(companyId: string, fn: (tx: Tx) => Promise<T>) =>
  withSetting("app.company_id", companyId, fn);

export const withUser = <T>(userId: string, fn: (tx: Tx) => Promise<T>) =>
  withSetting("app.user_id", userId, fn);

export const withInvite = <T>(inviteId: string, fn: (tx: Tx) => Promise<T>) =>
  withSetting("app.invite_id", inviteId, fn);
