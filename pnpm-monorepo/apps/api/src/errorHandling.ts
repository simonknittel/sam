import { SpanStatusCode, trace } from "@opentelemetry/api";
import {
  createProblem,
  PROBLEM_CONTENT_TYPE,
  ProblemCode,
  toProblem,
  type Problem,
} from "@sam-monorepo/api-contract/routes";
import type { Logger } from "@sam-monorepo/application";
import type {
  FastifyError,
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import { STATUS_CODES } from "node:http";
import { UnauthenticatedError } from "./authentication.js";

export const isClientError = (
  error: unknown,
): error is FastifyError & { readonly statusCode: number } =>
  error instanceof Error &&
  "statusCode" in error &&
  typeof error.statusCode === "number" &&
  error.statusCode >= 400 &&
  error.statusCode < 500;

const toProblemOfRequest = (error: unknown): Problem | null => {
  if (error instanceof UnauthenticatedError)
    return createProblem(ProblemCode.Unauthenticated, error.message);

  if (hasZodFastifySchemaValidationErrors(error))
    return createProblem(
      ProblemCode.InvalidRequest,
      "The request does not agree with the schema",
      error.validation.map(
        ({ instancePath, message }) =>
          `${error.validationContext ?? "request"}${instancePath}: ${message ?? "not valid"}`,
      ),
    );

  // An error of Fastify, for example a body that is not JSON or is too large
  if (isClientError(error))
    return {
      ...createProblem(ProblemCode.InvalidRequest, error.message),
      status: error.statusCode,
      title: STATUS_CODES[error.statusCode] ?? "Bad Request",
    };

  return null;
};

/**
 * Replaces the status of the instrumentation, which has the message of the
 * error: the message of a database error can have the values of a query
 */
export const markSpanAsFailed = () => {
  trace.getActiveSpan()?.setStatus({ code: SpanStatusCode.ERROR });
};

export const logRequestFailure = (
  log: Logger,
  request: FastifyRequest,
  error: unknown,
) => {
  log.error("A request failed", {
    method: request.method,
    // The pattern of the route: a path can have ids
    route: request.routeOptions.url,
    error,
  });
};

const sendProblem = (reply: FastifyReply, problem: Problem) =>
  reply.code(problem.status).type(PROBLEM_CONTENT_TYPE).send(problem);

/**
 * Each error is a problem (RFC 9457) without internal details. The public paths
 * replace the handler of the errors (`registerPublicErrorHandling()`).
 */
export const registerErrorHandling = (server: FastifyInstance, log: Logger) => {
  server.setErrorHandler(async (error, request, reply) => {
    markSpanAsFailed();

    let problem = toProblem(error) ?? toProblemOfRequest(error);
    if (!problem) {
      logRequestFailure(log, request, error);
      problem = createProblem(
        ProblemCode.InternalError,
        "The service cannot answer the request",
      );
    }

    return sendProblem(reply, problem);
  });

  server.setNotFoundHandler(async (_request, reply) =>
    sendProblem(
      reply,
      createProblem(ProblemCode.RouteNotFound, "The route does not exist"),
    ),
  );
};
