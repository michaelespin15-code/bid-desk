import pg from "pg";

let pool: pg.Pool | undefined;

export function openPool(connectionString: string, max: number): pg.Pool {
  const opened = new pg.Pool({ connectionString, max });
  // without a listener, Postgres closing an idle connection (a restart) would end the whole process
  opened.on("error", (error) => console.error(`idle database connection lost: ${error.message}`));
  return opened;
}

export function appPool(): pg.Pool {
  pool ??= openPool(requiredEnv("DATABASE_URL"), 5);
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
