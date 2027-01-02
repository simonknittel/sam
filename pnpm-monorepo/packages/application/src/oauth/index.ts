export { verifyAccessToken, type VerifiedAccessToken } from "./accessToken.js";
export {
  ACCESS_TOKEN_LIFETIME_IN_SECONDS,
  AUTHORIZATION_CODE_LIFETIME_IN_MILLISECONDS,
  DESKTOP_COMPANION_CLIENT_NAME,
  REFRESH_TOKEN_LIFETIME_IN_MILLISECONDS,
} from "./constants.js";
export { createGrant, type CreateGrantInput } from "./createGrant.js";
export { InvalidTokenError, SigningKeyUnavailableError } from "./errors.js";
export { findActiveGrant } from "./findActiveGrant.js";
export {
  loadClientMetadataDocument,
  type LoadedClientMetadataDocument,
} from "./loadClientMetadataDocument.js";
export { getProtectedResourceMetadata } from "./metadata.js";
export {
  OAuthAccessRefusal,
  loadOAuthAccess,
  type OAuthAccess,
} from "./oauthAccess.js";
export {
  consumeProviderRecord,
  deleteProviderRecord,
  findProviderRecord,
  findProviderRecordByUid,
  saveProviderRecord,
  type ProviderRecord,
  type ProviderRecordKey,
  type SaveProviderRecordInput,
} from "./providerRecords.js";
export {
  purgeExpiredOAuthRecords,
  type PurgeExpiredOAuthRecordsOutput,
} from "./purgeExpiredOAuthRecords.js";
export {
  resolvePrincipal,
  type Principal,
  type PrincipalGrant,
} from "./resolvePrincipal.js";
export {
  OAuthResource,
  getOAuthResourceOfClient,
  getOAuthResourceScope,
  getOAuthResourceUrl,
} from "./resources.js";
export { revokeGrant } from "./revokeGrant.js";
