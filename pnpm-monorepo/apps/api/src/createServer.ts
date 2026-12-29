import type { ApplicationContext } from "@sam-monorepo/application";
import fastify, { type FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { createRequestAuthentication } from "./authentication.js";
import { registerErrorHandling } from "./errorHandling.js";
import { registerHealthRoute } from "./healthRoute.js";
import { registerOpenApiDocument } from "./openApiDocument.js";
import type { PendingWork } from "./pendingWork.js";
import { createRouteRegistration } from "./registerRoute.js";
import { registerPenaltyEntryRoutes } from "./routes/penaltyEntries.js";
import { registerTaskRoutes } from "./routes/tasks.js";

export interface ServerOptions {
  readonly context: ApplicationContext;
  readonly serviceCredential: string;
  readonly isHealthy: () => Promise<boolean>;
  readonly pendingWork: PendingWork;
}

export const createServer = async ({
  context,
  serviceCredential,
  isHealthy,
  pendingWork,
}: ServerOptions): Promise<FastifyInstance> => {
  const server = fastify();
  server.setValidatorCompiler(validatorCompiler);
  server.setSerializerCompiler(serializerCompiler);

  registerErrorHandling(server, context.log);

  let isStopping = false;
  server.addHook("preClose", async () => {
    isStopping = true;
  });
  server.addHook("onSend", async (_request, reply) => {
    // The answers have personal data and depend on the user
    reply.header("cache-control", "no-store");
    // Else the stop waits for the end of the keep-alive time (72 seconds) of
    // each connection that has a running request at the stop
    if (isStopping) reply.header("connection", "close");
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

    const registerRoute = createRouteRegistration(apiRoutes, pendingWork);
    registerPenaltyEntryRoutes(registerRoute, context);
    registerTaskRoutes(registerRoute, context);
  });

  await server.ready();
  return server;
};
