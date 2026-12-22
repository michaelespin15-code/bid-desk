import pg from "pg";

let pool: pg.Pool | undefined;

export function appPool(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: requiredEnv("DATABASE_URL"), max: 5 });
  return pool;
}

export async function closePool(): Promise<void> {
  await pool?.end();
  pool = undefined;
}

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (run: npm run env)`);
  return value;
}
