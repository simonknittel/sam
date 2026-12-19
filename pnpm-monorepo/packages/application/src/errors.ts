import { isPrismaError, PrismaErrorCode } from "@sam-monorepo/database/client";

export class ForbiddenError extends Error {
  override readonly name = "ForbiddenError";

  constructor(message = "Forbidden", options?: ErrorOptions) {
    super(message, options);
  }
}

/** The target of the operation does not exist, or the actor cannot see it */
export class NotFoundError extends Error {
  override readonly name = "NotFoundError";

  constructor(message = "Not found", options?: ErrorOptions) {
    super(message, options);
  }
}

/**
 * The target is in a state that does not permit the operation, for example
 * an event that already ended
 */
export class ConflictError extends Error {
  override readonly name = "ConflictError";

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

export interface ValidationErrorOptions extends ErrorOptions {
  readonly details?: readonly string[];
}

/** The input is valid for the schema, but not for the current data */
export class ValidationError extends Error {
  override readonly name = "ValidationError";

  /**
   * English: each problem of a large input with its position. The MCP server
   * gives them to the AI agent, which corrects its input with them. The web
   * app shows only the text of the message.
   */
  readonly details: readonly string[];

  constructor(
    message: string,
    { details = [], ...options }: ValidationErrorOptions = {},
  ) {
    super(message, options);
    this.details = details;
  }
}

/** P2025 also comes when a record that the write connects is gone */
export const rethrowRecordNotFound = async <Result>(
  write: () => Promise<Result>,
  message: string,
): Promise<Result> => {
  try {
    return await write();
  } catch (error) {
    if (isPrismaError(error, PrismaErrorCode.RecordNotFound))
      throw new NotFoundError(message, { cause: error });

    throw error;
  }
};

export const rethrowUniqueConstraintFailed = async <Result>(
  write: () => Promise<Result>,
  message: string,
): Promise<Result> => {
  try {
    return await write();
  } catch (error) {
    if (isPrismaError(error, PrismaErrorCode.UniqueConstraintFailed))
      throw new ValidationError(message, { cause: error });

    throw error;
  }
};
