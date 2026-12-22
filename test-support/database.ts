import pg from "pg";
import { migrate, requiredEnv } from "../packages/db/src/index.ts";

try { process.loadEnvFile(new URL("../.env", import.meta.url)); } catch { /* CI sets them */ }

// each test file gets its own empty database, so the development data is never touched
export async function freshDatabase(name: string) {
  const urls = ["DATABASE_ADMIN_URL", "DATABASE_URL", "DATABASE_AUTH_URL", "DATABASE_AGENT_URL"].map((key) => {
    const url = new URL(requiredEnv(key));
    url.pathname = `/${name}`;
    return url.toString();
  });
  const [adminUrl, appUrl, authUrl, agentUrl] = urls as [string, string, string, string];
  const server = new pg.Client({ connectionString: requiredEnv("DATABASE_ADMIN_URL") });
  await server.connect();
  await server.query(`drop database if exists ${name} with (force)`);
  await server.query(`create database ${name}`);
  await server.end();
  await migrate({ adminUrl, appUrl, authUrl, agentUrl });
  process.env.DATABASE_URL = appUrl;
  return { adminUrl, appUrl, authUrl, agentUrl };
}

export async function connect(url: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}
