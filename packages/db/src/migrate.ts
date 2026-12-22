import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import { PgBoss } from "pg-boss";
import { RUN_QUEUE } from "./queue.ts";

const folder = new URL("../migrations/", import.meta.url);

export interface MigrateUrls { adminUrl: string; appUrl: string; authUrl: string }

export async function migrate(urls: MigrateUrls): Promise<string[]> {
  const admin = new pg.Client({ connectionString: urls.adminUrl });
  await admin.connect();
  try {
    await ensureLogin(admin, urls.appUrl);
    await ensureLogin(admin, urls.authUrl);
    const applied = await applyFiles(admin);
    await installQueue(admin, urls);
    return applied;
  } finally {
    await admin.end();
  }
}

// the app roles own nothing and cannot bypass row-level security
async function ensureLogin(admin: pg.Client, url: string) {
  const { username, password } = new URL(url);
  const role = admin.escapeIdentifier(username);
  const found = await admin.query("select 1 from pg_roles where rolname = $1", [username]);
  const verb = found.rowCount ? "alter" : "create";
  await admin.query(
    `${verb} role ${role} login nosuperuser nocreatedb nocreaterole nobypassrls
     password ${admin.escapeLiteral(decodeURIComponent(password))}`);
}

async function applyFiles(admin: pg.Client): Promise<string[]> {
  await admin.query(
    "create table if not exists schema_migration (name text primary key, applied_at timestamptz not null default now())");
  const done = await admin.query("select name from schema_migration");
  const seen = new Set(done.rows.map((row) => row.name));
  const pending = (await readdir(folder)).filter((name) => name.endsWith(".sql") && !seen.has(name)).sort();
  for (const name of pending) await applyFile(admin, name);
  return pending;
}

async function applyFile(admin: pg.Client, name: string) {
  const sql = await readFile(new URL(name, folder), "utf8");
  await admin.query("begin");
  try {
    await admin.query(sql);
    await admin.query("insert into schema_migration (name) values ($1)", [name]);
    await admin.query("commit");
  } catch (error) {
    await admin.query("rollback");
    throw error;
  }
}

async function installQueue(admin: pg.Client, urls: MigrateUrls) {
  const boss = new PgBoss({ connectionString: urls.adminUrl, supervise: false, schedule: false, max: 2 });
  await boss.start();
  await boss.createQueue(RUN_QUEUE, { retryLimit: 2, expireInSeconds: 600 });
  await boss.stop();
  const role = admin.escapeIdentifier(new URL(urls.appUrl).username);
  await admin.query(`grant usage on schema pgboss to ${role}`);
  await admin.query(`grant select, insert, update, delete on all tables in schema pgboss to ${role}`);
  await admin.query(`grant usage, select on all sequences in schema pgboss to ${role}`);
  await admin.query(`grant execute on all functions in schema pgboss to ${role}`);
}
