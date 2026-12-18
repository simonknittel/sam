import type {
  ApplicationContext,
  RelayActionAnswer,
  RelayService,
} from "@sam-monorepo/application";
import { ACTION_RESULT_WAIT_MILLISECONDS } from "@sam-monorepo/domain";
import {
  RELAY_INTERNAL_PATHS,
  relayActionAnswerSchema,
  RelayInternalOperation,
  signRelayInternalRequestToken,
  type RelayInternalRequest,
} from "./relayInternalRequestToken.js";

export interface RelayClientOptions {
  /**
   * The public WebSocket URL of the relay service (`ws:` or `wss:`). The
   * internal endpoints have the same host, with HTTP or HTTPS.
   */
  readonly url: string;
  /** The signing key of the app. Without a key, each request throws. */
  readonly signingKey: ApplicationContext["signingKey"];
  /** The issuer of the tokens: `urls.issuer` of the application context */
  readonly issuer: string;
  /**
   * The maximum time of one request. A ban waits for it, and a failure does
   * not undo the ban. An action request waits this time longer than the
   * relay service waits for the result (`ACTION_RESULT_WAIT_MILLISECONDS`).
   */
  readonly requestTimeoutMilliseconds: number;
}

/**
 * The client of the internal endpoints of the relay service of the Remote
 * Control Program (`apps/relay`). Each request carries a short-lived token
 * of the app (see `relayInternalRequestToken.ts`).
 */
export const createRelayClient = ({
  url,
  signingKey,
  issuer,
  requestTimeoutMilliseconds,
}: RelayClientOptions): RelayService => {
  const webSocketUrl = new URL(url);

  /**
   * Gives the response of a status 2xx. Throws when the relay service does
   * not accept the request.
   */
  const post = async (
    request: RelayInternalRequest,
    timeoutMilliseconds: number,
  ) => {
    const key = await signingKey();
    if (!key)
      throw new Error(
        "The app has no signing key for the requests to the relay service",
      );

    const token = await signRelayInternalRequestToken({
      signingKey: key,
      issuer,
      request,
    });
    const endpointUrl = new URL(
      RELAY_INTERNAL_PATHS[request.operation],
      webSocketUrl,
    );
    endpointUrl.protocol = endpointUrl.protocol === "ws:" ? "http:" : "https:";

    const response = await fetch(endpointUrl, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(timeoutMilliseconds),
    });
    if (!response.ok) {
      // The connection does not wait for a read of the body
      await response.body?.cancel();
      throw new Error(
        `The relay request ${request.operation} failed with status ${response.status}`,
      );
    }

    return response;
  };

  return {
    webSocketUrl,
    disconnectUser: async (userId) => {
      const response = await post(
        { operation: RelayInternalOperation.DisconnectUser, userId },
        requestTimeoutMilliseconds,
      );
      // The answer has no body
      await response.body?.cancel();
    },
    requestAction: async (request): Promise<RelayActionAnswer> => {
      const response = await post(
        { operation: RelayInternalOperation.RequestAction, ...request },
        ACTION_RESULT_WAIT_MILLISECONDS + requestTimeoutMilliseconds,
      );
      const answer = relayActionAnswerSchema.parse(await response.json());

      return {
        result: answer.result,
        reason: answer.reason,
        runtimeId: answer.runtime_id,
      };
    },
  };
};
