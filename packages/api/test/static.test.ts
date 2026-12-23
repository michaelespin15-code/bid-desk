import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";

let app: FastifyInstance;
let port: number;

// no request here reaches the database, so the address only has to parse
const settings = {
  databaseUrl: "postgres://nobody:x@127.0.0.1:1/none", secret: "s".repeat(40), origin: "http://127.0.0.1:3000",
};

beforeAll(async () => {
  const root = mkdtempSync(join(tmpdir(), "bid-desk-page-"));
  const dist = join(root, "dist");
  mkdirSync(join(dist, "assets"), { recursive: true });
  writeFileSync(join(dist, "index.html"), "<!doctype html><title>the page</title>");
  writeFileSync(join(dist, "assets", "app.js"), "console.log(1)");
  writeFileSync(join(root, "secret.txt"), "outside the folder");
  symlinkSync(join(root, "secret.txt"), join(dist, "link.txt"));
  app = await buildApp(settings, false, { send: async () => "job" }, { pageDir: dist });
  await app.listen({ host: "127.0.0.1", port: 0 });
  port = (app.server.address() as { port: number }).port;
});
afterAll(async () => { await app?.close(); });

// node's own request sends the path as written; a URL would tidy the dots away first
function fetchRaw(path: string): Promise<{ status: number; type: string; policy: string; body: string }> {
  return new Promise((resolve, reject) => {
    request({ host: "127.0.0.1", port, path }, (reply) => {
      let body = "";
      reply.on("data", (chunk) => { body += chunk; });
      reply.on("end", () => resolve({
        status: reply.statusCode!, type: String(reply.headers["content-type"]),
        policy: String(reply.headers["content-security-policy"]), body,
      }));
    }).on("error", reject).end();
  });
}

describe("the built page", () => {
  it("is served with its files and a policy that allows only its own scripts", async () => {
    const page = await fetchRaw("/");
    expect(page).toMatchObject({ status: 200, type: "text/html; charset=utf-8" });
    expect(page.policy).toContain("script-src 'self';");
    const script = await fetchRaw("/assets/app.js");
    expect(script).toMatchObject({ status: 200, type: "text/javascript; charset=utf-8", body: "console.log(1)" });
  });

  it("opens at a page address typed directly", async () => {
    for (const path of ["/notices/sample-001", "/invite/abc?x=1", "/company"]) {
      expect((await fetchRaw(path)).body).toContain("the page");
    }
  });

  it("gives nothing from outside its folder", async () => {
    const paths = ["/../secret.txt", "/%2e%2e/secret.txt", "/assets/..%2f..%2fsecret.txt",
      "/assets/../../secret.txt", "//secret.txt", "/link.txt"];
    for (const path of paths) expect((await fetchRaw(path)).body).not.toContain("outside");
  });

  it("leaves an unknown address under /api as a JSON 404", async () => {
    for (const path of ["/api", "/api/nothing", "/api/nothing?x=1"]) {
      const reply = await fetchRaw(path);
      expect(reply.status).toBe(404);
      expect(JSON.parse(reply.body)).toEqual({ error: "not_found" });
    }
  });
});
