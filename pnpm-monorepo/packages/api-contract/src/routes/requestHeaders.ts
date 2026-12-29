/**
 * The headers of a request of Next.js. `authorization` has the session token
 * of the user as a bearer token.
 */
export enum ApiRequestHeader {
  Authorization = "authorization",
  /** The secret that identifies the calling host */
  ServiceCredential = "x-service-credential",
  /**
   * "true" when the admin enabled admin mode. The service applies it only to an
   * admin.
   */
  AdminMode = "x-admin-mode",
  /**
   * The id of the user that the admin assumes. The service applies it only to
   * an admin.
   */
  AssumedUserId = "x-assumed-user-id",
}

export const BEARER_PREFIX = "Bearer ";
