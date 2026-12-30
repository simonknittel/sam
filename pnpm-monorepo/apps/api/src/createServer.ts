import { registerHealthRoute } from "@sam-monorepo/infrastructure/service";
import fastify, { type FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { createRequestAuthentication } from "./authentication.js";
import { registerErrorHandling } from "./errorHandling.js";
import {
  registerOpenApiDocument,
  registerOpenApiRoute,
} from "./openApiDocument.js";
import {
  registerPublicPaths,
  type PublicPathsOptions,
} from "./public/index.js";
import { createRouteRegistration } from "./registerRoute.js";
import { registerDesktopCompanionSignInRoutes } from "./routes/desktopCompanionSignIns.js";
import { registerMcpGrantRoutes } from "./routes/mcpGrants.js";
import { registerPenaltyEntryRoutes } from "./routes/penaltyEntries.js";
import { registerTaskRoutes } from "./routes/tasks.js";
import { registerZone, requireZones, Zone } from "./zones.js";

/** Bounds a caller that sends its request slowly. The answer can take longer. */
const REQUEST_TIMEOUT_MILLISECONDS = 30_000;

export interface ServerOptions extends PublicPathsOptions {
  readonly serviceCredential: string;
  readonly isHealthy: () => Promise<boolean>;
}

export const createServer = async ({
  serviceCredential,
  isHealthy,
  ...publicPathsOptions
}: ServerOptions): Promise<FastifyInstance> => {
  const { context, pendingWork } = publicPathsOptions;
  const server = fastify({ requestTimeout: REQUEST_TIMEOUT_MILLISECONDS });
  server.setValidatorCompiler(validatorCompiler);
  server.setSerializerCompiler(serializerCompiler);

  requireZones(server);
  registerErrorHandling(server, context.log);

  let isStopping = false;
  server.addHook("preClose", async () => {
    isStopping = true;
  });
  server.addHook("onSend", async (_request, reply) => {
    // Most answers have personal data or depend on the user. The files for AI
    // agents have the digests of each other, thus they must be equally new.
    if (!reply.hasHeader("cache-control"))
      reply.header("cache-control", "no-store");
    // Else the stop waits for the end of the keep-alive time (72 seconds) of
    // each connection that has a running request at the stop
    if (isStopping) reply.header("connection", "close");
  });

  await registerOpenApiDocument(server);

  await registerZone(server, Zone.FirstParty, (zone) => {
    const authenticate = createRequestAuthentication({
      context,
      serviceCredential,
    });
    zone.decorateRequest("actor", null);
    zone.addHook("onRequest", async (request) => {
      request.actor = await authenticate(request);
    });

    const registerRoute = createRouteRegistration(zone, pendingWork);
    registerPenaltyEntryRoutes(registerRoute, context);
    registerTaskRoutes(registerRoute, context);
    registerMcpGrantRoutes(registerRoute, context);
    registerDesktopCompanionSignInRoutes(registerRoute, context);
  });

  await registerZone(server, Zone.Public, (zone) => {
    registerHealthRoute(zone, isHealthy);
    registerOpenApiRoute(zone);
    registerPublicPaths(zone, publicPathsOptions);
  });

  await server.ready();
  return server;
};
