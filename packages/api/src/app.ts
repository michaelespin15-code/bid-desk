import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import { createAuth, type AuthSettings } from "./auth.ts";
import { authRoutes } from "./auth-routes.ts";
import { companyRoutes } from "./company-routes.ts";
import { reviewRoutes } from "./review-routes.ts";
import { guards, Refusal } from "./session.ts";

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

export async function buildApp(settings: AuthSettings, logger = false): Promise<FastifyInstance> {
  const app = Fastify({
    logger,
    bodyLimit: 64 * 1024,
    // refuse a wrong type or an extra field instead of quietly changing it
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  const { auth, options } = createAuth(settings);
  app.addHook("onClose", async () => { await options.database.end(); });
  app.addHook("onRequest", async (request) => {
    if (!READS.has(request.method) && request.headers.origin !== settings.origin) {
      throw new Refusal(403, "bad_origin");
    }
  });
  app.setErrorHandler(replyToError);
  app.setNotFoundHandler((_request, reply) => reply.status(404).send({ error: "not_found" }));
  authRoutes(app, auth, settings.origin);
  const guard = guards(auth);
  companyRoutes(app, guard, settings.origin);
  reviewRoutes(app, guard);
  return app;
}

const replyToError: Parameters<FastifyInstance["setErrorHandler"]>[0] = (error, request, reply) => {
  if (error instanceof Refusal) {
    return reply.status(error.status).send({ error: error.code, ...error.details });
  }
  const { validation, validationContext, statusCode, message } = error as FastifyError;
  if (validation && validationContext === "params") return reply.status(404).send({ error: "not_found" });
  if (statusCode && statusCode < 500) return reply.status(statusCode).send({ error: "invalid", message });
  request.log.error(error);
  return reply.status(500).send({ error: "server_error" });
};
