import type { ApplicationContext } from "@sam-monorepo/application";
import type { FastifyInstance } from "fastify";
import type { PendingWork } from "../pendingWork.js";
import { registerAgentFiles } from "./agentFiles.js";
import { registerConnectionTokenRoute } from "./connectionToken.js";
import { registerMcpServer } from "./mcpServer.js";
import { registerOAuthMetadata } from "./oauthMetadata.js";
import { registerPublicErrorHandling } from "./publicErrorHandling.js";

export interface PublicPathsOptions {
  readonly context: ApplicationContext;
  readonly pendingWork: PendingWork;
  /** The kill switch of the MCP server */
  readonly isMcpServerTurnedOff: () => boolean;
  readonly releaseVersion: string;
}

/** The paths that the proxy sends to the service */
export const registerPublicPaths = (
  scope: FastifyInstance,
  {
    context,
    pendingWork,
    isMcpServerTurnedOff,
    releaseVersion,
  }: PublicPathsOptions,
) => {
  registerPublicErrorHandling(scope, context.log);

  registerOAuthMetadata(scope, { context, isMcpServerTurnedOff });
  registerConnectionTokenRoute(scope, { context, pendingWork });
  registerAgentFiles(scope, context);
  scope.register(async (mcpScope) => {
    registerMcpServer(mcpScope, {
      context,
      pendingWork,
      isMcpServerTurnedOff,
      serverVersion: releaseVersion,
    });
  });
};
