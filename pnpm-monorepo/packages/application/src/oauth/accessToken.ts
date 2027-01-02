import { errors, jwtVerify } from "jose";
import * as z from "zod";
import { SIGNING_KEY_ALGORITHM, type ApplicationContext } from "../context.js";
import { isKeySetFetchError } from "../remoteControlProgram/runtimes/keySetErrors.js";
import { InvalidTokenError, SigningKeyUnavailableError } from "./errors.js";
import { getOAuthResourceUrl, type OAuthResource } from "./resources.js";

/** The media type of a JWT access token (RFC 9068 section 2.1) */
const ACCESS_TOKEN_TYPE = "at+jwt";

/** `jwtVerify()` checks the other claims */
const accessTokenClaimsSchema = z.object({
  sub: z.string().min(1),
  grant_id: z.string().min(1),
  client_id: z.string().min(1),
  scope: z.string(),
  exp: z.number(),
});

export interface VerifiedAccessToken {
  readonly userId: string;
  readonly grantId: string;
  readonly clientId: string;
  readonly scopes: string[];
  /** Seconds since the epoch, like `exp` and the `AuthInfo` of the MCP SDK */
  readonly expiresAt: number;
  /** The audience */
  readonly resource: URL;
  readonly oauthResource: OAuthResource;
}

type VerificationContext = Pick<
  ApplicationContext,
  "accessTokenVerificationKey" | "urls" | "now"
>;

/**
 * Does not load the grant: `resolvePrincipal()` checks the revocation. A
 * token of a different resource is not valid.
 *
 * @throws InvalidTokenError when the token is not valid
 * @throws SigningKeyUnavailableError when the host cannot read the key set of
 * the authentication service, or does not know it
 */
export const verifyAccessToken = async (
  context: VerificationContext,
  token: string,
  oauthResource: OAuthResource,
): Promise<VerifiedAccessToken> => {
  const { accessTokenVerificationKey } = context;
  if (!accessTokenVerificationKey)
    throw new SigningKeyUnavailableError(
      "The host does not know the key set of the authentication service",
    );

  const resource = getOAuthResourceUrl(context, oauthResource);

  let payload;
  try {
    ({ payload } = await jwtVerify(token, accessTokenVerificationKey, {
      issuer: context.urls.accessTokenIssuer,
      audience: resource.href,
      algorithms: [SIGNING_KEY_ALGORITHM],
      typ: ACCESS_TOKEN_TYPE,
      currentDate: context.now(),
      requiredClaims: ["sub", "jti", "exp", "iat"],
    }));
  } catch (error) {
    if (error instanceof errors.JOSEError && !isKeySetFetchError(error))
      throw new InvalidTokenError(error.message, { cause: error });

    // `jose` gives the error of a failed connection unchanged
    throw new SigningKeyUnavailableError(
      "The key set of the authentication service cannot be read",
      { cause: error },
    );
  }

  const claims = accessTokenClaimsSchema.safeParse(payload);
  if (!claims.success)
    throw new InvalidTokenError("The access token has invalid claims");

  return {
    userId: claims.data.sub,
    grantId: claims.data.grant_id,
    clientId: claims.data.client_id,
    scopes: claims.data.scope.split(" ").filter(Boolean),
    expiresAt: claims.data.exp,
    // `jwtVerify()` checked that the audience is this URL
    resource: new URL(resource),
    oauthResource,
  };
};
