import type { FastifyInstance } from "fastify";

export const HEALTH_PATH = "/health";

/** 200 when the database answers, else 503. The body has no details. */
export const registerHealthRoute = (
  server: FastifyInstance,
  isHealthy: () => Promise<boolean>,
) => {
  server.get(
    HEALTH_PATH,
    { schema: { hide: true } },
    async (_request, reply) => {
      const healthy = await isHealthy();

      return reply
        .code(healthy ? 200 : 503)
        .send({ status: healthy ? "ok" : "unavailable" });
    },
  );
};
