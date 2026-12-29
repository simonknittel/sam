import type { FastifyInstance, FastifyReply } from "fastify";

/**
 * The public paths use no cookies, and browser-based clients (for example the
 * MCP Inspector) call them from a different origin
 */
export const CORS_HEADERS = { "access-control-allow-origin": "*" };

export const registerPreflight = (
  scope: FastifyInstance,
  path: string,
  allowedMethods: string,
  allowedHeaders: string,
) => {
  scope.options(path, async (_request, reply) =>
    reply
      .code(204)
      .headers({
        ...CORS_HEADERS,
        "access-control-allow-methods": allowedMethods,
        "access-control-allow-headers": allowedHeaders,
      })
      .send(),
  );
};

/** A kill switch is on, or the service cannot verify or sign tokens now */
export const sendTemporarilyUnavailable = (reply: FastifyReply) =>
  reply
    .code(503)
    .headers(CORS_HEADERS)
    .send({ error: "temporarily_unavailable" });
