import {
  createProblem,
  PROBLEM_CONTENT_TYPE,
  ProblemCode,
  toProblem,
  type Problem,
} from "@sam-monorepo/api-contract/routes";
import type { Logger } from "@sam-monorepo/application";
import type { FastifyError, FastifyInstance } from "fastify";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import { STATUS_CODES } from "node:http";
import { UnauthenticatedError } from "./authentication.js";

const isClientError = (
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

/** Each error of the service is a problem (RFC 9457) without internal details */
export const registerErrorHandling = (server: FastifyInstance, log: Logger) => {
  server.setErrorHandler(async (error, request, reply) => {
    let problem = toProblem(error) ?? toProblemOfRequest(error);
    if (!problem) {
      log.error("A request failed", {
        method: request.method,
        // The pattern of the route: a path can have ids
        route: request.routeOptions.url,
        error,
      });
      problem = createProblem(
        ProblemCode.InternalError,
        "The service cannot answer the request",
      );
    }

    return reply
      .code(problem.status)
      .type(PROBLEM_CONTENT_TYPE)
      .serializer(JSON.stringify)
      .send(problem);
  });

  server.setNotFoundHandler(async (_request, reply) => {
    const problem = createProblem(
      ProblemCode.RouteNotFound,
      "The route does not exist",
    );

    return reply
      .code(problem.status)
      .type(PROBLEM_CONTENT_TYPE)
      .send(JSON.stringify(problem));
  });
};
