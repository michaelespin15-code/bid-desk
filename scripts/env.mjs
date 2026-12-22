import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

const file = new URL("../.env", import.meta.url);
const secret = () => randomBytes(32).toString("hex");

if (!existsSync(file)) {
  const port = process.env.BID_DESK_DB_PORT ?? "55440";
  const [admin, app, auth] = [secret(), secret(), secret()];
  const url = (user, password) => `postgres://${user}:${password}@127.0.0.1:${port}/bid_desk`;
  const lines = [
    `POSTGRES_PASSWORD=${admin}`,
    `DATABASE_ADMIN_URL=${url("postgres", admin)}`,
    `DATABASE_URL=${url("bid_app", app)}`,
    `DATABASE_AUTH_URL=${url("bid_auth", auth)}`,
    `BETTER_AUTH_SECRET=${secret()}`,
    `SEED_PASSWORD=${secret().slice(0, 20)}`,
    "APP_ORIGIN=http://127.0.0.1:5173",
    "PORT=3000",
  ];
  writeFileSync(file, `${lines.join("\n")}\n`, { mode: 0o600 });
  console.log("wrote .env");
} else {
  console.log(".env already there, left alone");
}
