import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import type { FastifyReply } from "fastify";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};
const HEADERS = {
  "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
    + "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
};

// the folder is read once at start, so no request can ever name a file outside it (links are skipped)
export function builtPage(dir: string) {
  const files = new Map<string, { type: string; body: Buffer }>();
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const url = `/${relative(dir, path).split(sep).join("/")}`;
    files.set(url, { type: TYPES[extname(path)] ?? "application/octet-stream", body: readFileSync(path) });
  }
  const index = files.get("/index.html");
  if (!index) throw new Error(`no index.html in ${dir}`);
  // any other address is one the page routes itself
  return (path: string, reply: FastifyReply) => {
    const file = files.get(path) ?? index;
    return reply.headers(HEADERS).type(file.type).send(file.body);
  };
}
