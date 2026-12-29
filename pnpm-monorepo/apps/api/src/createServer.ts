import type { ApplicationContext } from "@sam-monorepo/application";
import fastify, {
  type FastifyInstance,
  type FastifyPluginCallback,
} from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { createRequestAuthentication } from "./authentication.js";
import { registerErrorHandling } from "./errorHandling.js";
import { registerHealthRoute } from "./healthRoute.js";
import { registerOpenApiDocument } from "./openApiDocument.js";
import { registerPenaltyEntryRoutes } from "./routes/penaltyEntries.js";
import { registerTaskRoutes } from "./routes/tasks.js";

export interface ServerOptions {
  readonly context: ApplicationContext;
  readonly serviceCredential: string;
  readonly isHealthy: () => Promise<boolean>;
  /** See `Telemetry` */
  readonly telemetryPlugin?: FastifyPluginCallback | null;
}

export const createServer = async ({
  context,
  serviceCredential,
  isHealthy,
  telemetryPlugin,
}: ServerOptions): Promise<FastifyInstance> => {
  const server = fastify();
  server.setValidatorCompiler(validatorCompiler);
  server.setSerializerCompiler(serializerCompiler);

  // Before the routes, because it changes their registration
  if (telemetryPlugin) await server.register(telemetryPlugin);

  registerErrorHandling(server, context.log);
  // The answers have personal data and depend on the user
  server.addHook("onSend", async (_request, reply) => {
    reply.header("cache-control", "no-store");
  });

  await registerOpenApiDocument(server);
  registerHealthRoute(server, isHealthy);

  const authenticate = createRequestAuthentication({
    context,
    serviceCredential,
  });
  server.decorateRequest("actor", null);
  await server.register(async (apiRoutes) => {
    apiRoutes.addHook("onRequest", async (request) => {
      request.actor = await authenticate(request);
    });

    registerPenaltyEntryRoutes(apiRoutes, context);
    registerTaskRoutes(apiRoutes, context);
  });

  await server.ready();
  return server;
};
