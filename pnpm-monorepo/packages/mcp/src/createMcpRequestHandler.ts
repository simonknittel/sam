import {
  bearerAuthChallengeResponse,
  getOAuthProtectedResourceMetadataUrl,
  hostHeaderValidationResponse,
  OAuthError,
  OAuthErrorCode,
  verifyBearerToken,
  type AuthInfo,
  type VerifyBearerTokenOptions,
} from "@modelcontextprotocol/server";
import {
  ForbiddenError,
  getProtectedResourceMetadata,
  InvalidTokenError,
  OAuthResource,
  resolvePrincipal,
  SigningKeyUnavailableError,
  verifyAccessToken,
  type ApplicationContext,
} from "@sam-monorepo/application";
import {
  createSamMcpHandler,
  toAuthInfoExtra,
  type CreateSamMcpHandlerOptions,
} from "./createSamMcpHandler.js";

/** The access token and the principal of a request */
export type McpAuthentication = AuthInfo;

/**
 * Two steps, thus the host reads the body only for a request that the first
 * step accepts
 */
export interface McpRequestHandler {
  /**
   * Checks the `Host` header, the access token, its connection and the
   * permission of the user. Does not read the body.
   *
   * @returns the answer for a refused request
   */
  readonly authenticate: (
    context: ApplicationContext,
    request: Request,
  ) => Promise<McpAuthentication | Response>;
  readonly handle: (
    request: Request,
    authentication: McpAuthentication,
  ) => Promise<Response>;
}

export interface CreateMcpRequestHandlerOptions extends CreateSamMcpHandlerOptions {
  /**
   * The context for the requests of one connected client. Its audit writer
   * stores the client, thus the use cases do not know about it.
   */
  readonly createGrantContext: (grantId: string) => ApplicationContext;
}

type ChallengeOptions = Pick<
  VerifyBearerTokenOptions,
  "requiredScopes" | "resourceMetadataUrl"
>;

const toRefusal = (
  { log }: ApplicationContext,
  error: unknown,
  challengeOptions: ChallengeOptions,
) => {
  if (error instanceof InvalidTokenError)
    return bearerAuthChallengeResponse(
      new OAuthError(OAuthErrorCode.InvalidToken, error.message),
      challengeOptions,
    );

  // For example a request without a token
  if (error instanceof OAuthError)
    return bearerAuthChallengeResponse(error, challengeOptions);

  // Not `insufficient_scope`: another token does not help the user
  if (error instanceof ForbiddenError)
    return Response.json(
      {
        error: "forbidden",
        error_description: "The user has no access to the app",
      },
      { status: 403 },
    );

  log.error("Failed to authenticate an MCP request", { error });

  // Not `401`: the token can be valid, and the client must not discard it
  if (error instanceof SigningKeyUnavailableError)
    return Response.json({ error: "temporarily_unavailable" }, { status: 503 });

  return Response.json({ error: "server_error" }, { status: 500 });
};

/**
 * Create it one time. The check of the `Host` header protects against DNS
 * rebinding. The host adds only its own concerns, for example the kill switch
 * and CORS.
 */
export const createMcpRequestHandler = ({
  createGrantContext,
  ...options
}: CreateMcpRequestHandlerOptions): McpRequestHandler => {
  const handler = createSamMcpHandler(options);

  return {
    authenticate: async (context, request) => {
      const { mcpResourceUrl } = context.urls;
      const hostResponse = hostHeaderValidationResponse(request, [
        mcpResourceUrl.hostname,
      ]);
      if (hostResponse) return hostResponse;

      const challengeOptions: ChallengeOptions = {
        // The challenge names the scopes of the metadata document
        requiredScopes: getProtectedResourceMetadata(context, OAuthResource.Mcp)
          .scopes_supported,
        resourceMetadataUrl:
          getOAuthProtectedResourceMetadataUrl(mcpResourceUrl),
      };

      try {
        return await verifyBearerToken(
          request.headers.get("authorization") ?? undefined,
          {
            ...challengeOptions,
            expectedResource: mcpResourceUrl,
            verifier: {
              verifyAccessToken: async (token) => {
                const verifiedToken = await verifyAccessToken(
                  context,
                  token,
                  OAuthResource.Mcp,
                );
                const grantContext = createGrantContext(verifiedToken.grantId);
                const { actor, grant } = await resolvePrincipal(
                  grantContext,
                  verifiedToken,
                );

                return {
                  token,
                  clientId: verifiedToken.clientId,
                  scopes: verifiedToken.scopes,
                  expiresAt: verifiedToken.expiresAt,
                  resource: verifiedToken.resource,
                  extra: toAuthInfoExtra({
                    context: grantContext,
                    actor,
                    disabledToolNames: grant.disabledToolNames,
                    disabledToolGroups: grant.disabledToolGroups,
                  }),
                };
              },
            },
          },
        );
      } catch (error) {
        return toRefusal(context, error, challengeOptions);
      }
    },
    handle: (request, authentication) =>
      handler.fetch(request, { authInfo: authentication }),
  };
};
