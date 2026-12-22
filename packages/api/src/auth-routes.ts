import type { FastifyInstance, FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { CLIENT_IP_HEADER } from "./auth.ts";
import type { Auth } from "./session.ts";

function toWebRequest(request: FastifyRequest, origin: string): Request {
  const headers = fromNodeHeaders({ ...request.headers, [CLIENT_IP_HEADER]: request.ip });
  // the body is re-serialized, so the length the client declared no longer applies
  headers.delete("content-length");
  return new Request(new URL(request.url, origin), {
    method: request.method,
    headers,
    body: request.body ? JSON.stringify(request.body) : undefined,
  });
}

export function authRoutes(app: FastifyInstance, auth: Auth, origin: string) {
  app.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    async handler(request, reply) {
      const response = await auth.handler(toWebRequest(request, origin));
      reply.status(response.status);
      response.headers.forEach((value, key) => reply.header(key, value));
      return reply.send(response.body ? await response.text() : null);
    },
  });
}
