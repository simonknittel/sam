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
  DESKTOP_COMPANION_CLIENT_NAME,
  getDesktopCompanionClientId,
} from "./desktopCompanionClient.js";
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
  canUseOAuthResource,
  getOAuthResourceOfClient,
  getOAuthResourceScope,
  getOAuthResourceUrl,
} from "./resources.js";
export { revokeGrant } from "./revokeGrant.js";

/**
 * Only the OAuth login of the app (`modules/oauth`) uses the exports below. It
 * is for the installed versions of the desktop companion that do not know the
 * authentication service. The next release deletes the exports with their
 * files. Only `desktopCompanionClient.ts`, `errors.ts` and `metadata.ts` stay.
 */
export { createAppLoginContext, toDesktopCompanionActor } from "./appLogin.js";
export {
  createGrantWithAuthorizationCode,
  type CreateGrantWithAuthorizationCodeInput,
  type CreateGrantWithAuthorizationCodeOutput,
} from "./createGrantWithAuthorizationCode.js";
export { getDesktopCompanionClientMetadataDocument } from "./desktopCompanionClient.js";
export { OAuthTokenError, OAuthTokenErrorCode } from "./errors.js";
export { getAuthorizationServerMetadata } from "./metadata.js";
export {
  redeemAuthorizationCode,
  redeemAuthorizationCodeInputSchema,
} from "./redeemAuthorizationCode.js";
export {
  refreshAccessToken,
  refreshAccessTokenInputSchema,
} from "./refreshAccessToken.js";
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
  type ValidAuthorizationRequest,
} from "./validateAuthorizationRequest.js";
