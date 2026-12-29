export {
  issueAccessToken,
  verifyAccessToken,
  type VerifiedAccessToken,
} from "./accessToken.js";
export {
  ACCESS_TOKEN_LIFETIME_IN_SECONDS,
  AUTHORIZATION_CODE_LIFETIME_IN_MILLISECONDS,
  REFRESH_TOKEN_LIFETIME_IN_MILLISECONDS,
} from "./constants.js";
export { createGrant, type CreateGrantInput } from "./createGrant.js";
export {
  createGrantWithAuthorizationCode,
  type CreateGrantWithAuthorizationCodeInput,
  type CreateGrantWithAuthorizationCodeOutput,
} from "./createGrantWithAuthorizationCode.js";
export {
  DESKTOP_COMPANION_CLIENT_NAME,
  getDesktopCompanionClientId,
  getDesktopCompanionClientMetadataDocument,
} from "./desktopCompanionClient.js";
export {
  InvalidTokenError,
  OAuthTokenError,
  OAuthTokenErrorCode,
  SigningKeyUnavailableError,
} from "./errors.js";
export { findActiveGrant } from "./findActiveGrant.js";
export {
  loadClientMetadataDocument,
  type LoadedClientMetadataDocument,
} from "./loadClientMetadataDocument.js";
export {
  getAuthorizationServerMetadata,
  getProtectedResourceMetadata,
} from "./metadata.js";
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
  redeemAuthorizationCode,
  redeemAuthorizationCodeInputSchema,
} from "./redeemAuthorizationCode.js";
export {
  refreshAccessToken,
  refreshAccessTokenInputSchema,
} from "./refreshAccessToken.js";
export type { ClientMetadata } from "./resolveClientMetadata.js";
export {
  resolvePrincipal,
  type Principal,
  type PrincipalGrant,
} from "./resolvePrincipal.js";
export {
  OAuthResource,
  canUseOAuthResource,
  getOAuthResourceOfClient,
  getOAuthResourceScope,
  getOAuthResourceUrl,
  toOAuthResourceActor,
} from "./resources.js";
export { revokeGrant } from "./revokeGrant.js";
export { revokeToken, revokeTokenInputSchema } from "./revokeToken.js";
export type { TokenResponse } from "./tokenResponse.js";
export {
  AuthorizationClientErrorReason,
  AuthorizationErrorCode,
  AuthorizationRequestValidationKind,
  buildAuthorizationResponseUrl,
  validateAuthorizationRequest,
  type AuthorizationRequestParameters,
  type AuthorizationRequestValidation,
} from "./validateAuthorizationRequest.js";
