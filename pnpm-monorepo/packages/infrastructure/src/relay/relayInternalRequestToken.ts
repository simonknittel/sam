import {
  isKeySetFetchError,
  KeySetUnavailableError,
  SIGNING_KEY_ALGORITHM,
  type RelayActionRequest,
  type SigningKey,
} from "@sam-monorepo/application";
import {
  actionRequestContentSchema,
  ActionResult,
  actionResultReasonSchema,
  gameActionNameSchema,
  RECORD_ID_PATTERN,
  runtimeIdSchema,
} from "@sam-monorepo/domain";
import { errors, jwtVerify, SignJWT, type JWTVerifyGetKey } from "jose";
import * as z from "zod";

/**
 * The tokens of the internal requests of the app to the relay service of the
 * Remote Control Program. The app signs them with its signing key (ES256),
 * and the relay service verifies them with the JSON Web Key Set of the app.
 * Thus the app and the relay service share no secret.
 *
 * - `iss`: the base URL of the app without the trailing slash (`urls.issuer`
 *   of the application context).
 * - `aud`: `RELAY_INTERNAL_REQUEST_TOKEN_AUDIENCE`. The connection tokens of
 *   the runtimes have a different audience
 *   (`RUNTIME_CONNECTION_TOKEN_AUDIENCE` of `application`), thus one token
 *   kind never works as the other one.
 * - `operation` and its target: a token is valid only for one endpoint and
 *   one target. The requests have no body. `disconnect_user`: the user
 *   (`user_id`). `request_action`: one action request (`request_id`, the
 *   owner, the requester and the action). The relay service accepts each
 *   `request_id` only once, thus a copy of the token cannot repeat the
 *   action.
 * - `iat` and `exp`: a lifetime of `TOKEN_LIFETIME_SECONDS`.
 */

const RELAY_INTERNAL_REQUEST_TOKEN_AUDIENCE = "sam_relay_internal";

/** The ids of the citizens */
const idSchema = z.string().regex(RECORD_ID_PATTERN);

export enum RelayInternalOperation {
  /** Closes all runtime connections of a user, after a ban */
  DisconnectUser = "disconnect_user",
  /**
   * Sends an action request to one runtime of the owner, and answers with
   * the result (`relayActionAnswerSchema`)
   */
  RequestAction = "request_action",
}

/** The path of each internal endpoint of the relay service */
export const RELAY_INTERNAL_PATHS = {
  [RelayInternalOperation.DisconnectUser]: "/internal/disconnect-user",
  [RelayInternalOperation.RequestAction]: "/internal/request-action",
} as const satisfies Record<RelayInternalOperation, string>;

export type RelayInternalRequest =
  | {
      readonly operation: RelayInternalOperation.DisconnectUser;
      readonly userId: string;
    }
  | ({
      readonly operation: RelayInternalOperation.RequestAction;
    } & RelayActionRequest);

/** The app sends the request at once after it signs the token */
const TOKEN_LIFETIME_SECONDS = 60;

/**
 * The relay service keeps the id of each action request for this time, thus
 * it refuses a second request with the same token
 */
export const RELAY_INTERNAL_REQUEST_TOKEN_LIFETIME_MILLISECONDS =
  TOKEN_LIFETIME_SECONDS * 1_000;

const toClaims = (request: RelayInternalRequest) => {
  switch (request.operation) {
    case RelayInternalOperation.DisconnectUser:
      return { operation: request.operation, user_id: request.userId };

    case RelayInternalOperation.RequestAction:
      return {
        operation: request.operation,
        request_id: request.requestId,
        owner_citizen_id: request.ownerCitizenId,
        requester_citizen_id: request.requesterCitizenId,
        action_name: request.actionName,
        hold_milliseconds: request.holdMilliseconds,
      };

    default:
      throw new Error(
        `Unknown relay operation: ${JSON.stringify(request satisfies never)}`,
      );
  }
};

/**
 * The answer of `request_action` (status 200). A result of the relay
 * service itself (for example `unavailable`) has no runtime.
 */
export const relayActionAnswerSchema = z.object({
  result: z.enum(ActionResult),
  /** Null for `applied` */
  reason: actionResultReasonSchema.nullable(),
  /** The runtime that got the request. Null when no runtime got it. */
  runtime_id: runtimeIdSchema.nullable(),
});

export type RelayActionAnswerBody = z.infer<typeof relayActionAnswerSchema>;

/** Never log the token */
export const signRelayInternalRequestToken = ({
  signingKey,
  issuer,
  request,
}: {
  readonly signingKey: SigningKey;
  readonly issuer: string;
  readonly request: RelayInternalRequest;
}): Promise<string> =>
  new SignJWT(toClaims(request))
    .setProtectedHeader({ alg: signingKey.algorithm, kid: signingKey.keyId })
    .setIssuer(issuer)
    .setAudience(RELAY_INTERNAL_REQUEST_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${TOKEN_LIFETIME_SECONDS}s`)
    .sign(signingKey.privateKey);

const claimsSchema = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal(RelayInternalOperation.DisconnectUser),
    user_id: z.string().min(1),
  }),
  z.object({
    operation: z.literal(RelayInternalOperation.RequestAction),
    request_id: z.uuid(),
    owner_citizen_id: idSchema,
    requester_citizen_id: idSchema,
    action_name: gameActionNameSchema,
    hold_milliseconds: actionRequestContentSchema.shape.hold_milliseconds,
  }),
]);

const toRequest = (
  claims: z.infer<typeof claimsSchema>,
): RelayInternalRequest => {
  switch (claims.operation) {
    case RelayInternalOperation.DisconnectUser:
      return { operation: claims.operation, userId: claims.user_id };

    case RelayInternalOperation.RequestAction:
      return {
        operation: claims.operation,
        requestId: claims.request_id,
        ownerCitizenId: claims.owner_citizen_id,
        requesterCitizenId: claims.requester_citizen_id,
        actionName: claims.action_name,
        holdMilliseconds: claims.hold_milliseconds,
      };

    default:
      throw new Error(
        `Unknown relay operation: ${JSON.stringify(claims satisfies never)}`,
      );
  }
};

/** The token of an internal request is not valid. The endpoint answers 401. */
export class RelayInternalRequestTokenError extends Error {
  override readonly name = "RelayInternalRequestTokenError";

  constructor(
    message = "The token of the internal request is not valid",
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/**
 * The check of an internal endpoint of the relay service: it verifies the
 * signature, the algorithm, the issuer, the audience, the expiry and the
 * operation of the token.
 *
 * @throws RelayInternalRequestTokenError when the token is not valid or is for
 * a different operation. The endpoint answers 401.
 * @throws KeySetUnavailableError when the key set of the app cannot be read.
 * The endpoint answers 503.
 */
export const verifyRelayInternalRequestToken = async ({
  token,
  key,
  issuer,
  operation,
}: {
  readonly token: string;
  /** The relay service gives `createRemoteJWKSet()` of the key set of the app */
  readonly key: JWTVerifyGetKey;
  readonly issuer: string;
  /** The operation of the endpoint */
  readonly operation: RelayInternalOperation;
}): Promise<RelayInternalRequest> => {
  let payload;
  try {
    ({ payload } = await jwtVerify(token, key, {
      issuer,
      audience: RELAY_INTERNAL_REQUEST_TOKEN_AUDIENCE,
      algorithms: [SIGNING_KEY_ALGORITHM],
      requiredClaims: ["iat", "exp"],
    }));
  } catch (error) {
    if (isKeySetFetchError(error))
      throw new KeySetUnavailableError(undefined, { cause: error });

    if (error instanceof errors.JOSEError)
      throw new RelayInternalRequestTokenError(undefined, { cause: error });

    throw error;
  }

  const claims = claimsSchema.safeParse(payload);
  if (!claims.success || claims.data.operation !== operation)
    throw new RelayInternalRequestTokenError();

  return toRequest(claims.data);
};
