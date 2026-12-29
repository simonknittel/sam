import {
  ForbiddenError,
  SigningKeyUnavailableError,
  type Logger,
} from "@sam-monorepo/application";
import type { FastifyInstance } from "fastify";
import {
  isClientError,
  logRequestFailure,
  markSpanAsFailed,
} from "../errorHandling.js";
import { sendTemporarilyUnavailable } from "./publicAnswers.js";

/** The errors of OAuth 2.0, without internal details */
export const registerPublicErrorHandling = (
  scope: FastifyInstance,
  log: Logger,
) => {
  scope.setErrorHandler(async (error, request, reply) => {
    markSpanAsFailed();

    if (error instanceof ForbiddenError)
      return reply.code(403).send({ error: "forbidden" });

    // An error of Fastify, for example a body that is too large or not valid
    if (isClientError(error))
      return reply.code(error.statusCode).send({ error: "invalid_request" });

    logRequestFailure(log, request, error);

    if (error instanceof SigningKeyUnavailableError)
      return sendTemporarilyUnavailable(reply);

    return reply.code(500).send({ error: "server_error" });
  });
};
