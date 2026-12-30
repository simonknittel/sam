import {
  getProtectedResourceMetadata,
  OAuthResource,
  type ApplicationContext,
} from "@sam-monorepo/application";
import type { FastifyInstance } from "fastify";
import {
  CORS_HEADERS,
  registerPreflight,
  sendTemporarilyUnavailable,
} from "./publicAnswers.js";

const PROTECTED_RESOURCE_METADATA_PATH =
  "/.well-known/oauth-protected-resource";

/**
 * Long enough to spare clients a fetch for each connection, short enough
 * that a change of the documents reaches the clients soon
 */
const CACHE_CONTROL = "public, max-age=300, s-maxage=300";

/** RFC 9728 section 3.1: the well-known path with the path of the resource */
export const getProtectedResourceMetadataUrl = (resourceUrl: URL) =>
  new URL(
    `${PROTECTED_RESOURCE_METADATA_PATH}${resourceUrl.pathname}`,
    resourceUrl,
  );

interface OAuthMetadataOptions {
  readonly context: ApplicationContext;
  readonly isMcpServerTurnedOff: () => boolean;
}

/**
 * The protected resource metadata (RFC 9728). The clients read it before they
 * have a token. The kill switch of the resource stops it.
 */
export const registerOAuthMetadata = (
  scope: FastifyInstance,
  { context, isMcpServerTurnedOff }: OAuthMetadataOptions,
) => {
  const registerDocument = (
    path: string,
    resource: OAuthResource,
    isTurnedOff: () => boolean | Promise<boolean>,
  ) => {
    const document = getProtectedResourceMetadata(context, resource);

    scope.get(path, async (_request, reply) => {
      if (await isTurnedOff()) return sendTemporarilyUnavailable(reply);

      return reply
        .headers({ ...CORS_HEADERS, "cache-control": CACHE_CONTROL })
        .send(document);
    });
    registerPreflight(scope, path, "GET, OPTIONS", "*");
  };

  const { mcpResourceUrl, remoteControlProgramResourceUrl } = context.urls;
  for (const path of [
    // For clients that look only at the root
    PROTECTED_RESOURCE_METADATA_PATH,
    getProtectedResourceMetadataUrl(mcpResourceUrl).pathname,
  ])
    registerDocument(path, OAuthResource.Mcp, isMcpServerTurnedOff);

  registerDocument(
    getProtectedResourceMetadataUrl(remoteControlProgramResourceUrl).pathname,
    OAuthResource.RemoteControlProgram,
    context.isRemoteControlProgramTurnedOff,
  );
};
