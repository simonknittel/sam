/**
 * The values of the login of the desktop companion (decision 35) and of its
 * connection tokens. The export of the shared definitions contains them, thus
 * the desktop companion has no copy of them (principle 11). The route folders
 * of the app must agree with the paths on the SAM address.
 */

/**
 * The document with the public addresses of the authentication service and of
 * the API service, on the SAM address. The desktop companion trusts only the
 * hosts of this document, thus a service can move without a new version of the
 * program.
 */
export const DESKTOP_COMPANION_CONFIGURATION_PATH =
  "/api/remote-control-program/desktop-companion/configuration";

export interface DesktopCompanionConfiguration {
  /** The authentication service (RFC 8414), without a trailing slash */
  readonly issuer: string;
  /** The resource (RFC 8707) and the audience of the access tokens */
  readonly resource: string;
  /** The route of the connection tokens for the relay service */
  readonly connection_token_url: string;
}

/** RFC 8414 section 3 */
export const AUTHORIZATION_SERVER_METADATA_PATH =
  "/.well-known/oauth-authorization-server";

/**
 * The resource (RFC 8707) and the audience of the access tokens, on the address
 * of the API service
 */
export const REMOTE_CONTROL_PROGRAM_SERVICE_RESOURCE_PATH =
  "/remote-control-program";

/**
 * The route of the API service with the connection tokens of the desktop
 * companion
 */
export const REMOTE_CONTROL_PROGRAM_SERVICE_CONNECTION_TOKEN_PATH = `${REMOTE_CONTROL_PROGRAM_SERVICE_RESOURCE_PATH}/connection-token`;

/**
 * The only scope of the Remote Control Program: the desktop companion gets
 * connection tokens for the runtime of the citizen of the user
 */
export const REMOTE_CONTROL_PROGRAM_SCOPE = "remote_control_program";

/** The client id of the desktop companion at the authentication service */
export const DESKTOP_COMPANION_CLIENT_ID = "sam-desktop-companion";

/**
 * The program listens on a random port of the loopback interface for one
 * redirect, and adds this port to the URI. The authorization server ignores
 * the port of a loopback redirect URI (RFC 8252 section 7.3).
 */
export const DESKTOP_COMPANION_REDIRECT_URI = "http://127.0.0.1/callback";

/**
 * The route of the app with the connection tokens of the browser runtime, for
 * the session of the app
 */
export const RUNTIME_CONNECTION_TOKEN_PATH =
  "/api/remote-control-program/connection-token";
