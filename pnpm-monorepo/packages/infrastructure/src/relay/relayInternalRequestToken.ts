import {
  isKeySetFetchError,
  KeySetUnavailableError,
  SIGNING_KEY_ALGORITHM,
  type RelayActionRequest,
  type RelayLiveFrame,
  type SigningKey,
} from "@sam-monorepo/application";
import {
  actionRequestContentSchema,
  ActionResult,
  actionResultReasonSchema,
  gameActionNameSchema,
  GRPC_CONNECTOR,
  grpcLiveFramesDescriptionSchema,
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
 *   action. `watch_leases_changed`: the viewer (`viewer_citizen_id`).
 *   `read_newest_live_frame`: the owner (`owner_citizen_id`).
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
  /**
   * The watch leases of a viewer for the states changed: the relay service
   * starts and stops the live lanes, and sends the full states to the viewer
   */
  WatchLeasesChanged = "watch_leases_changed",
  /**
   * Answers with the newest frame of the live lane of an owner
   * (`relayLiveFrameAnswerSchema`)
   */
  ReadNewestLiveFrame = "read_newest_live_frame",
}

/** The path of each internal endpoint of the relay service */
export const RELAY_INTERNAL_PATHS = {
  [RelayInternalOperation.DisconnectUser]: "/internal/disconnect-user",
  [RelayInternalOperation.RequestAction]: "/internal/request-action",
  [RelayInternalOperation.WatchLeasesChanged]: "/internal/watch-leases-changed",
  [RelayInternalOperation.ReadNewestLiveFrame]:
    "/internal/read-newest-live-frame",
} as const satisfies Record<RelayInternalOperation, string>;

export type RelayInternalRequest =
  | {
      readonly operation: RelayInternalOperation.DisconnectUser;
      readonly userId: string;
    }
  | ({
      readonly operation: RelayInternalOperation.RequestAction;
    } & RelayActionRequest)
  | {
      readonly operation: RelayInternalOperation.WatchLeasesChanged;
      readonly viewerCitizenId: string;
    }
  | {
      readonly operation: RelayInternalOperation.ReadNewestLiveFrame;
      readonly ownerCitizenId: string;
    };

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

    case RelayInternalOperation.WatchLeasesChanged:
      return {
        operation: request.operation,
        viewer_citizen_id: request.viewerCitizenId,
      };

    case RelayInternalOperation.ReadNewestLiveFrame:
      return {
        operation: request.operation,
        owner_citizen_id: request.ownerCitizenId,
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

/** The answer of `read_newest_live_frame` (status 200) */
export const relayLiveFrameAnswerSchema = z.object({
  /** Null while the live lane of the owner is off, and before its first frame */
  frame: grpcLiveFramesDescriptionSchema
    .pick({
      connector_version: true,
      game_environment: true,
      game_build: true,
      game_version: true,
    })
    .extend({
      runtime_id: runtimeIdSchema,
      observed_at: z.iso.datetime(),
      received_at: z.iso.datetime(),
      bytes: z
        .base64()
        // Four characters for each three bytes
        .max(Math.ceil(GRPC_CONNECTOR.maximumFrameBytes / 3) * 4),
    })
    .nullable(),
});

export type RelayLiveFrameAnswerBody = z.infer<
  typeof relayLiveFrameAnswerSchema
>;

export const createRelayLiveFrameAnswer = (
  frame: RelayLiveFrame | null,
): RelayLiveFrameAnswerBody => ({
  frame: frame && {
    connector_version: frame.connectorVersion,
    game_environment: frame.gameEnvironment,
    game_build: frame.gameBuild,
    game_version: frame.gameVersion,
    runtime_id: frame.runtimeId,
    observed_at: frame.observedAt.toISOString(),
    received_at: frame.receivedAt.toISOString(),
    bytes: Buffer.from(frame.bytes).toString("base64"),
  },
});

/** @throws ZodError when the answer is not valid */
export const parseRelayLiveFrameAnswer = (
  body: unknown,
): RelayLiveFrame | null => {
  const { frame } = relayLiveFrameAnswerSchema.parse(body);

  return (
    frame && {
      connectorVersion: frame.connector_version,
      gameEnvironment: frame.game_environment,
      gameBuild: frame.game_build,
      gameVersion: frame.game_version,
      runtimeId: frame.runtime_id,
      observedAt: new Date(frame.observed_at),
      receivedAt: new Date(frame.received_at),
      bytes: Uint8Array.from(Buffer.from(frame.bytes, "base64")),
    }
  );
};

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
  z.object({
    operation: z.literal(RelayInternalOperation.WatchLeasesChanged),
    viewer_citizen_id: idSchema,
  }),
  z.object({
    operation: z.literal(RelayInternalOperation.ReadNewestLiveFrame),
    owner_citizen_id: idSchema,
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

    case RelayInternalOperation.WatchLeasesChanged:
      return {
        operation: claims.operation,
        viewerCitizenId: claims.viewer_citizen_id,
      };

    case RelayInternalOperation.ReadNewestLiveFrame:
      return {
        operation: claims.operation,
        ownerCitizenId: claims.owner_citizen_id,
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
