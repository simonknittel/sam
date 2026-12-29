import * as z from "zod";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "./errors.js";

/** The errors of the API are problem details (RFC 9457) */
export const PROBLEM_CONTENT_TYPE = "application/problem+json";

export enum ProblemCode {
  /** The request does not agree with the schema of the route */
  InvalidRequest = "invalid_request",
  Unauthenticated = "unauthenticated",
  Forbidden = "forbidden",
  /** The target of the operation */
  NotFound = "not_found",
  /** The service does not have the route, for example because it is older */
  RouteNotFound = "route_not_found",
  Conflict = "conflict",
  /** The request agrees with the schema, but not with the current data */
  ValidationFailed = "validation_failed",
  InternalError = "internal_error",
}

export const problemSchema = z.object({
  title: z.string(),
  status: z.int(),
  code: z.enum(ProblemCode).describe("Identifies the kind of the problem."),
  detail: z
    .string()
    .describe("English. The message of the error, for example for a log."),
  errors: z
    .array(z.string())
    .optional()
    .describe("Each single problem of the input."),
});

export type Problem = z.output<typeof problemSchema>;

interface ProblemKind {
  readonly status: number;
  readonly title: string;
}

export const PROBLEM_KINDS: Readonly<Record<ProblemCode, ProblemKind>> = {
  [ProblemCode.InvalidRequest]: { status: 400, title: "Bad Request" },
  [ProblemCode.Unauthenticated]: { status: 401, title: "Unauthorized" },
  [ProblemCode.Forbidden]: { status: 403, title: "Forbidden" },
  [ProblemCode.NotFound]: { status: 404, title: "Not Found" },
  [ProblemCode.RouteNotFound]: { status: 404, title: "Not Found" },
  [ProblemCode.Conflict]: { status: 409, title: "Conflict" },
  [ProblemCode.ValidationFailed]: {
    status: 422,
    title: "Unprocessable Content",
  },
  [ProblemCode.InternalError]: { status: 500, title: "Internal Server Error" },
};

export const createProblem = (
  code: ProblemCode,
  detail: string,
  errors: readonly string[] = [],
): Problem => ({
  ...PROBLEM_KINDS[code],
  code,
  detail,
  ...(errors.length > 0 && { errors: [...errors] }),
});

/** Null for an error that is not an error of the use cases */
export const toProblem = (error: unknown): Problem | null => {
  if (error instanceof ForbiddenError)
    return createProblem(ProblemCode.Forbidden, error.message);

  if (error instanceof NotFoundError)
    return createProblem(ProblemCode.NotFound, error.message);

  if (error instanceof ConflictError)
    return createProblem(ProblemCode.Conflict, error.message);

  if (error instanceof ValidationError)
    return createProblem(
      ProblemCode.ValidationFailed,
      error.message,
      error.details,
    );

  return null;
};

/** The opposite of `toProblem()`. Null for a problem that no use case makes. */
export const toErrorOfProblem = ({
  code,
  detail,
  errors,
}: Problem): Error | null => {
  switch (code) {
    case ProblemCode.Forbidden:
      return new ForbiddenError(detail);

    case ProblemCode.NotFound:
      return new NotFoundError(detail);

    case ProblemCode.Conflict:
      return new ConflictError(detail);

    case ProblemCode.ValidationFailed:
      return new ValidationError(detail, { details: errors });

    case ProblemCode.InvalidRequest:
    case ProblemCode.Unauthenticated:
    case ProblemCode.RouteNotFound:
    case ProblemCode.InternalError:
      return null;

    default:
      throw new Error(`Unknown problem code: ${code satisfies never}`);
  }
};
