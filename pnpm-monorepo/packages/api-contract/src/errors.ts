/**
 * The errors of the use cases. The API service sends them as a problem
 * (`problem.ts`), and the client makes the same error from the problem. Thus a
 * caller handles an error in the same way with and without the network.
 */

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
