import { getLoginContext } from "@/modules/oauth/utils/getLoginContext";
import {
  temporarilyUnavailableResponse,
  tokenEndpointResponse,
} from "@/modules/oauth/utils/responses";
import {
  parseTokenEndpointInput,
  readTokenEndpointForm,
  toTokenEndpointErrorResponse,
} from "@/modules/oauth/utils/tokenEndpoint";
import {
  OAuthTokenError,
  OAuthTokenErrorCode,
  redeemAuthorizationCode,
  redeemAuthorizationCodeInputSchema,
  refreshAccessToken,
  refreshAccessTokenInputSchema,
  type ApplicationContext,
} from "@sam-monorepo/application";

const handleTokenRequest = (
  context: ApplicationContext,
  fields: Record<string, string>,
) => {
  switch (fields.grant_type) {
    case "authorization_code":
      return redeemAuthorizationCode(
        context,
        parseTokenEndpointInput(redeemAuthorizationCodeInputSchema, fields),
      );

    case "refresh_token":
      return refreshAccessToken(
        context,
        parseTokenEndpointInput(refreshAccessTokenInputSchema, fields),
      );

    case undefined:
      throw new OAuthTokenError(
        OAuthTokenErrorCode.InvalidRequest,
        "The grant_type parameter is missing",
      );

    default:
      throw new OAuthTokenError(
        OAuthTokenErrorCode.UnsupportedGrantType,
        "The supported grant types are authorization_code and refresh_token",
      );
  }
};

/**
 * RFC 6749 section 3.2. Public by design: the client is a public client, PKCE
 * and the single-use codes and refresh tokens protect it
 */
export const POST = async (request: Request) => {
  try {
    const context = getLoginContext();
    if (await context.isRemoteControlProgramTurnedOff())
      return temporarilyUnavailableResponse();

    return tokenEndpointResponse(
      await handleTokenRequest(context, await readTokenEndpointForm(request)),
    );
  } catch (error) {
    return toTokenEndpointErrorResponse(error, "token");
  }
};
