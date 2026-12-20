import {
  KeySetUnavailableError,
  type Logger,
  type RelayActionRequest,
  type RelayLiveFrame,
} from "@sam-monorepo/application";
import { connectionTokenSchema } from "@sam-monorepo/domain";
import {
  createRelayLiveFrameAnswer,
  RELAY_INTERNAL_PATHS,
  RelayInternalOperation,
  RelayInternalRequestTokenError,
  verifyRelayInternalRequestToken,
  type RelayActionAnswerBody,
} from "@sam-monorepo/infrastructure";
import type { JWTVerifyGetKey } from "jose";
import type { IncomingMessage, ServerResponse } from "node:http";
import { DuplicateActionRequestError } from "./actionRequests.js";

const HEALTH_PATH = "/health";

const BEARER_PREFIX = "Bearer ";

/** Only for the parse of the path */
const PATH_BASE_URL = "http://localhost";

/** The path of the request. Undefined when the request has no valid URL. */
export const getRequestPath = (request: IncomingMessage) =>
  URL.parse(request.url ?? "", PATH_BASE_URL)?.pathname;

enum HttpStatus {
  Ok = 200,
  NoContent = 204,
  BadRequest = 400,
  Unauthorized = 401,
  NotFound = 404,
  MethodNotAllowed = 405,
  Conflict = 409,
  ContentTooLarge = 413,
  InternalServerError = 500,
  ServiceUnavailable = 503,
}

export interface HttpEndpointOptions {
  readonly log: Logger;
  /** The log of the refused requests, which clients without a valid token can cause */
  readonly throttledLog: Logger;
  /** The JSON Web Key Set of the app */
  readonly keySet: JWTVerifyGetKey;
  /** The issuer of the tokens of the app (`urls.issuer` of the context) */
  readonly issuer: string;
  /** False while the relay service stops or when the database does not answer */
  readonly isHealthy: () => Promise<boolean>;
  /** Closes the runtime connections of the user with `access_denied` */
  readonly disconnectUser: (userId: string) => void;
  /**
   * Sends the action request to a runtime of the owner and waits for the
   * result (`ActionRequestBroker`). Throws `DuplicateActionRequestError`
   * for a second request with the same id.
   */
  readonly requestAction: (
    request: RelayActionRequest,
  ) => Promise<RelayActionAnswerBody>;
  /** The watch leases of the viewer changed. Does not wait for the result (`LiveLanes`). */
  readonly handleWatchLeaseChange: (viewerCitizenId: string) => void;
  /** Null while the live lane of the owner is off, and before its first frame */
  readonly getNewestLiveFrame: (
    ownerCitizenId: string,
  ) => RelayLiveFrame | null;
}

const respond = (
  response: ServerResponse,
  status: HttpStatus,
  headers: Record<string, string> = {},
  body?: object,
) => {
  response.writeHead(status, {
    ...headers,
    ...(body !== undefined && { "content-type": "application/json" }),
  });
  response.end(body === undefined ? undefined : JSON.stringify(body));
};

/**
 * The internal requests have no body (see `createRelayClient()` of
 * `infrastructure`). The relay service never reads a body.
 */
const hasBody = (request: IncomingMessage) =>
  request.headers["transfer-encoding"] !== undefined ||
  Number(request.headers["content-length"] ?? 0) > 0;

const readBearerToken = (request: IncomingMessage) => {
  const authorization = request.headers.authorization;
  if (!authorization?.startsWith(BEARER_PREFIX)) return null;

  const token = connectionTokenSchema.safeParse(
    authorization.slice(BEARER_PREFIX.length),
  );
  return token.success ? token.data : null;
};

/**
 * The HTTP endpoints of the relay service next to the WebSocket endpoint:
 *
 * - `GET /health`: 200 when the server runs and the database answers, else
 *   503. The body has no details.
 * - The internal endpoints of the app (`RELAY_INTERNAL_PATHS`): `POST`
 *   with a short-lived ES256 token of the app for the operation of the
 *   endpoint (`verifyRelayInternalRequestToken()`) and without a body. 401
 *   without a valid token, 503 when the key set of the app cannot be read,
 *   413 with a body. `disconnect_user`: 204 after the operation.
 *   `request_action`: 200 with the result (`relayActionAnswerSchema`) after
 *   the result of the runtime or the end of the wait, 409 for a second
 *   request with the same id. `watch_leases_changed`: 204 at once.
 *   `read_newest_live_frame`: 200 with the frame of the owner of the token
 *   (`relayLiveFrameAnswerSchema`).
 */
export const createHttpRequestHandler = ({
  log,
  throttledLog,
  keySet,
  issuer,
  isHealthy,
  disconnectUser,
  requestAction,
  handleWatchLeaseChange,
  getNewestLiveFrame,
}: HttpEndpointOptions) => {
  const handleInternalRequest = async (
    request: IncomingMessage,
    response: ServerResponse,
    operation: RelayInternalOperation,
  ) => {
    // The answers before the end of the operation close the connection: the relay service does not read a body
    const token = readBearerToken(request);
    if (token === null) {
      respond(response, HttpStatus.Unauthorized, { connection: "close" });
      return;
    }

    let internalRequest;
    try {
      internalRequest = await verifyRelayInternalRequestToken({
        token,
        key: keySet,
        issuer,
        operation,
      });
    } catch (error) {
      if (error instanceof KeySetUnavailableError) {
        log.error("The key set of the app cannot be read", {
          operation,
          error,
        });
        respond(response, HttpStatus.ServiceUnavailable, {
          connection: "close",
        });
        return;
      }
      if (!(error instanceof RelayInternalRequestTokenError)) throw error;

      throttledLog.warn(
        "Refused an internal request with a token that is not valid",
        {
          operation,
        },
      );
      respond(response, HttpStatus.Unauthorized, { connection: "close" });
      return;
    }

    if (hasBody(request)) {
      respond(response, HttpStatus.ContentTooLarge, { connection: "close" });
      return;
    }

    switch (internalRequest.operation) {
      case RelayInternalOperation.DisconnectUser:
        disconnectUser(internalRequest.userId);
        respond(response, HttpStatus.NoContent);
        break;

      case RelayInternalOperation.RequestAction: {
        let answer: RelayActionAnswerBody;
        try {
          answer = await requestAction(internalRequest);
        } catch (error) {
          if (!(error instanceof DuplicateActionRequestError)) throw error;

          throttledLog.warn("Refused an action request with a known id", {
            operation,
            requestId: internalRequest.requestId,
          });
          respond(response, HttpStatus.Conflict);
          return;
        }

        respond(
          response,
          HttpStatus.Ok,
          { "cache-control": "no-store" },
          answer,
        );
        break;
      }

      case RelayInternalOperation.WatchLeasesChanged:
        handleWatchLeaseChange(internalRequest.viewerCitizenId);
        respond(response, HttpStatus.NoContent);
        break;

      case RelayInternalOperation.ReadNewestLiveFrame:
        respond(
          response,
          HttpStatus.Ok,
          { "cache-control": "no-store" },
          createRelayLiveFrameAnswer(
            getNewestLiveFrame(internalRequest.ownerCitizenId),
          ),
        );
        break;

      default:
        throw new Error(
          `Unknown relay operation: ${JSON.stringify(internalRequest satisfies never)}`,
        );
    }
  };

  const routeRequest = async (
    request: IncomingMessage,
    response: ServerResponse,
  ) => {
    const path = getRequestPath(request);
    const internalOperation = Object.values(RelayInternalOperation).find(
      (operation) => RELAY_INTERNAL_PATHS[operation] === path,
    );

    if (path === HEALTH_PATH) {
      if (request.method !== "GET") {
        respond(response, HttpStatus.MethodNotAllowed, { allow: "GET" });
        return;
      }

      const healthy = await isHealthy();
      respond(
        response,
        healthy ? HttpStatus.Ok : HttpStatus.ServiceUnavailable,
        { "cache-control": "no-store" },
        { status: healthy ? "ok" : "unavailable" },
      );
      return;
    }

    if (internalOperation !== undefined) {
      if (request.method !== "POST") {
        respond(response, HttpStatus.MethodNotAllowed, { allow: "POST" });
        return;
      }

      await handleInternalRequest(request, response, internalOperation);
      return;
    }

    respond(
      response,
      path === undefined ? HttpStatus.BadRequest : HttpStatus.NotFound,
    );
  };

  return (request: IncomingMessage, response: ServerResponse) => {
    routeRequest(request, response).catch((error: unknown) => {
      log.error("An HTTP request of the relay service failed", { error });
      if (response.headersSent) response.destroy();
      else respond(response, HttpStatus.InternalServerError);
    });
  };
};
