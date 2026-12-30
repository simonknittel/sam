import {
  authenticateDesktopCompanion,
  ConflictError,
  InvalidTokenError,
  issueDesktopCompanionConnectionToken,
  issueRuntimeConnectionTokenInputSchema,
  SigningKeyUnavailableError,
  type ApplicationContext,
  type IssueRuntimeConnectionTokenInput,
  type Principal,
} from "@sam-monorepo/application";
import { REMOTE_CONTROL_PROGRAM_SERVICE_CONNECTION_TOKEN_PATH } from "@sam-monorepo/domain";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { PendingWork } from "../pendingWork.js";
import { getProtectedResourceMetadataUrl } from "./oauthMetadata.js";
import { sendTemporarilyUnavailable } from "./publicAnswers.js";

/** The body has only the id of the runtime */
const MAXIMUM_BODY_BYTES = 4 * 1024;

/** RFC 6750 section 2.1. The scheme is case-insensitive (RFC 9110). */
const BEARER_TOKEN = /^Bearer ([A-Za-z0-9\-._~+/]+=*)$/i;

declare module "fastify" {
  interface FastifyRequest {
    /** Set before the service reads the body of the request */
    desktopCompanion: Principal | null;
  }
}

interface ConnectionTokenOptions {
  readonly context: ApplicationContext;
  readonly pendingWork: PendingWork;
}

/**
 * A short-lived token for one connection of the desktop companion to the relay
 * service, for its access token. The answers are in "Connection and tokens" of
 * `docs/architecture/remote-control-program/README.md`.
 */
export const registerConnectionTokenRoute = (
  scope: FastifyInstance,
  { context, pendingWork }: ConnectionTokenOptions,
) => {
  const { remoteControlProgramResourceUrl } = context.urls;
  const metadataUrl = getProtectedResourceMetadataUrl(
    remoteControlProgramResourceUrl,
  );

  /** RFC 6750 section 3 with the metadata URL of RFC 9728 section 5.1 */
  const sendBearerChallenge = (
    reply: FastifyReply,
    error: "invalid_request" | "invalid_token",
    status: number,
  ) =>
    reply
      .code(status)
      .header(
        "www-authenticate",
        `Bearer error="${error}", resource_metadata="${metadataUrl.href}"`,
      )
      .send({ error });

  scope.decorateRequest("desktopCompanion", null);
  scope.post(REMOTE_CONTROL_PROGRAM_SERVICE_CONNECTION_TOKEN_PATH, {
    bodyLimit: MAXIMUM_BODY_BYTES,
    schema: { body: issueRuntimeConnectionTokenInputSchema },
    // The token before the body: a request without a valid token gets 401
    onRequest: async (request, reply) => {
      if (await context.isRemoteControlProgramTurnedOff())
        return sendTemporarilyUnavailable(reply);

      const { authorization } = request.headers;
      if (authorization === undefined)
        return sendBearerChallenge(reply, "invalid_token", 401);

      const accessToken = BEARER_TOKEN.exec(authorization)?.[1];
      if (!accessToken)
        return sendBearerChallenge(reply, "invalid_request", 400);

      try {
        request.desktopCompanion = await authenticateDesktopCompanion(
          context,
          accessToken,
        );
      } catch (error) {
        if (error instanceof InvalidTokenError)
          return sendBearerChallenge(reply, "invalid_token", 401);

        throw error;
      }
    },
    handler: async (request) => {
      const { desktopCompanion } = request;
      if (!desktopCompanion)
        throw new Error("The request is not authenticated");

      try {
        return await pendingWork.track(
          issueDesktopCompanionConnectionToken(
            context,
            desktopCompanion,
            // Fastify validated the body with the schema
            request.body as IssueRuntimeConnectionTokenInput,
          ),
        );
      } catch (error) {
        // The only conflict: the service has no signing key
        if (error instanceof ConflictError)
          throw new SigningKeyUnavailableError(error.message, { cause: error });

        throw error;
      }
    },
  });
};
