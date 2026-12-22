import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const file = new URL("../.env", import.meta.url);
const secret = () => randomBytes(32).toString("hex");

if (!existsSync(file)) {
  const port = process.env.BID_DESK_DB_PORT ?? "55440";
  const [admin, app, auth, agent] = [secret(), secret(), secret(), secret()];
  const url = (user, password) => `postgres://${user}:${password}@127.0.0.1:${port}/bid_desk`;
  const lines = [
    `POSTGRES_PASSWORD=${admin}`,
    `DATABASE_ADMIN_URL=${url("postgres", admin)}`,
    `DATABASE_URL=${url("bid_app", app)}`,
    `DATABASE_AUTH_URL=${url("bid_auth", auth)}`,
    `DATABASE_AGENT_URL=${url("bid_agent", agent)}`,
    `BETTER_AUTH_SECRET=${secret()}`,
    `SEED_PASSWORD=${secret().slice(0, 20)}`,
    "APP_ORIGIN=http://127.0.0.1:5173",
    "PORT=3000",
  ];
  writeFileSync(file, `${lines.join("\n")}\n`, { mode: 0o600 });
  console.log("wrote .env");
} else {
  addAgentLogin();
}

// a .env written before the worker had its own login gets that one line added
function addAgentLogin() {
  const env = readFileSync(file, "utf8");
  const app = /^DATABASE_URL=(.*)$/m.exec(env);
  if (!app || /^DATABASE_AGENT_URL=/m.test(env)) return console.log(".env already there, left alone");
  const url = new URL(app[1]);
  url.username = "bid_agent";
  url.password = secret();
  appendFileSync(file, `DATABASE_AGENT_URL=${url}\n`);
  console.log("added DATABASE_AGENT_URL to .env");
}
