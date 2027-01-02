/**
 * Also for a revoked grant and a banned user. The MCP endpoint answers `401`
 * with the `invalid_token` challenge.
 */
export class InvalidTokenError extends Error {
  override readonly name = "InvalidTokenError";

  constructor(
    message = "The access token is not valid",
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/** The API service answers `503` */
export class SigningKeyUnavailableError extends Error {
  override readonly name = "SigningKeyUnavailableError";

  constructor(
    message = "No signing key is configured",
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
