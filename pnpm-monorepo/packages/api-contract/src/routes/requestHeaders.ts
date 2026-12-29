/** The headers of a request (see `ApiCredentials` of the client) */
export enum ApiRequestHeader {
  /** The session token of the user as a bearer token */
  Authorization = "authorization",
  ServiceCredential = "x-service-credential",
  AdminMode = "x-admin-mode",
  AssumedUserId = "x-assumed-user-id",
}

export const BEARER_PREFIX = "Bearer ";
