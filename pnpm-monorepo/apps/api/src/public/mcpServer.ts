import type { ApplicationContext } from "@sam-monorepo/application";
import { createPrismaAuditWriter } from "@sam-monorepo/infrastructure";
import {
  createMcpRequestHandler,
  type McpAuthentication,
} from "@sam-monorepo/mcp";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { PendingWork } from "../pendingWork.js";
import {
  CORS_HEADERS,
  registerPreflight,
  sendTemporarilyUnavailable,
} from "./publicAnswers.js";

/** The default of the MCP SDK */
const MAXIMUM_BODY_BYTES = 4 * 1024 * 1024;

declare module "fastify" {
  interface FastifyRequest {
    /** Set before the service reads the body of an MCP request */
    mcpAuthentication: McpAuthentication | null;
  }
}

/** The MCP SDK works with the `Request` of the Fetch API */
const toWebRequest = (request: FastifyRequest, url: URL) => {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers))
    for (const headerValue of [value ?? []].flat())
      headers.append(name, headerValue);

  return new Request(url, {
    method: request.method,
    headers,
    body: request.body as Buffer<ArrayBuffer> | undefined,
  });
};

interface McpServerOptions {
  readonly context: ApplicationContext;
  readonly pendingWork: PendingWork;
  readonly isMcpServerTurnedOff: () => boolean;
  readonly serverVersion: string;
}

/**
 * The endpoint of the MCP server (see `docs/architecture/mcp-server.md`). Give
 * it a scope of its own: the SDK parses the body, not Fastify.
 */
export const registerMcpServer = (
  scope: FastifyInstance,
  {
    context,
    pendingWork,
    isMcpServerTurnedOff,
    serverVersion,
  }: McpServerOptions,
) => {
  const { mcpResourceUrl } = context.urls;
  const path = mcpResourceUrl.pathname;
  const handler = createMcpRequestHandler({
    serverVersion,
    onerror: (error) => {
      // The SDK also calls it for each request that it refuses, for example a
      // request of the legacy `initialize` handshake. Thus a warning, and only
      // the message: the error can contain data of the request.
      context.log.warn("The MCP handler refused a request or failed", {
        reason: error.message,
      });
    },
    createGrantContext: (oauthGrantId) => ({
      ...context,
      audit: createPrismaAuditWriter({
        prisma: context.prisma,
        log: context.log,
        triggeredViaMcp: true,
        oauthGrantId,
        defer: pendingWork.start,
      }),
    }),
  });

  scope.removeAllContentTypeParsers();
  scope.addContentTypeParser(
    "*",
    { parseAs: "buffer" },
    async (_request: FastifyRequest, body: Buffer) => body,
  );
  scope.decorateRequest("mcpAuthentication", null);

  scope.post(path, {
    bodyLimit: MAXIMUM_BODY_BYTES,
    // Before the service reads the body
    onRequest: async (request, reply) => {
      reply.headers({
        ...CORS_HEADERS,
        // The challenge of a `401` tells a client where the authorization
        // server is
        "access-control-expose-headers": "WWW-Authenticate",
      });
      if (isMcpServerTurnedOff()) return sendTemporarilyUnavailable(reply);

      const authentication = await handler.authenticate(
        context,
        toWebRequest(request, mcpResourceUrl),
      );
      if (authentication instanceof Response) return reply.send(authentication);

      request.mcpAuthentication = authentication;
    },
    handler: async (request, reply) => {
      const { mcpAuthentication } = request;
      if (!mcpAuthentication)
        throw new Error("The request is not authenticated");

      // Without an abort signal: like in `/v1`, a tool that started completes
      // also when its caller closed the connection, and the stop waits for it.
      // Fastify cancels the body of the answer.
      return reply.send(
        await pendingWork.track(
          handler.handle(
            toWebRequest(request, mcpResourceUrl),
            mcpAuthentication,
          ),
        ),
      );
    },
  });
  registerPreflight(
    scope,
    path,
    "POST, OPTIONS",
    "Authorization, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Method, Mcp-Name",
  );
  // The transport of MCP: a server without sessions and streams answers 405
  scope.route({
    method: ["GET", "DELETE"],
    url: path,
    handler: async (_request, reply) =>
      reply.code(405).header("allow", "POST, OPTIONS").send(),
  });
};
