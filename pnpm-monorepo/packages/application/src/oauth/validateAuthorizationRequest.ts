import {
  DESKTOP_COMPANION_REDIRECT_URI,
  REMOTE_CONTROL_PROGRAM_SCOPE,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { ApplicationContext } from "../context.js";
import { MAX_URL_LENGTH, PKCE_VALUE } from "./constants.js";
import { getDesktopCompanionClientId } from "./desktopCompanionClient.js";
import { matchRedirectUri } from "./matchRedirectUri.js";

export type AuthorizationRequestParameters = Readonly<
  Record<string, string | string[] | undefined>
>;

export enum AuthorizationRequestValidationKind {
  Valid = "valid",
  /**
   * The client or its redirect URI is not valid. The server must not
   * redirect (RFC 6749 section 4.1.2.1): it shows the error to the user.
   */
  ClientError = "client_error",
  /** The server sends the error to the redirect URI of the client */
  RedirectError = "redirect_error",
}

export enum AuthorizationClientErrorReason {
  /** Each client except the desktop companion */
  InvalidClientId = "invalid_client_id",
  InvalidRedirectUri = "invalid_redirect_uri",
}

/** The error codes of RFC 6749 section 4.1.2.1 and RFC 8707 section 2 */
export enum AuthorizationErrorCode {
  InvalidRequest = "invalid_request",
  AccessDenied = "access_denied",
  UnsupportedResponseType = "unsupported_response_type",
  InvalidScope = "invalid_scope",
  InvalidTarget = "invalid_target",
}

const MAX_STATE_LENGTH = 512;

/**
 * A parameter that the request repeats is an array, thus it is not valid (RFC
 * 6749 section 3.1)
 */
const authorizationRequestSchema = z.object({
  code_challenge: z.string().regex(PKCE_VALUE),
  code_challenge_method: z.literal("S256"),
  scope: z.string().max(1000).optional(),
  resource: z.string().max(MAX_URL_LENGTH).optional(),
});

export interface ValidAuthorizationRequest {
  readonly kind: AuthorizationRequestValidationKind.Valid;
  /** With the port of the request */
  readonly redirectUri: string;
  readonly codeChallenge: string;
  readonly state: string | undefined;
}

export type AuthorizationRequestValidation =
  | ValidAuthorizationRequest
  | {
      readonly kind: AuthorizationRequestValidationKind.ClientError;
      readonly reason: AuthorizationClientErrorReason;
    }
  | {
      readonly kind: AuthorizationRequestValidationKind.RedirectError;
      readonly redirectUri: string;
      readonly error: AuthorizationErrorCode;
      /** A short English text without internal data */
      readonly description: string;
      readonly state: string | undefined;
    };

/**
 * The consent page calls it before it shows the consent, and the approve and
 * deny actions call it again with the parameters of the form
 */
export const validateAuthorizationRequest = (
  context: ApplicationContext,
  parameters: AuthorizationRequestParameters,
): AuthorizationRequestValidation => {
  if (parameters.client_id !== getDesktopCompanionClientId(context))
    return {
      kind: AuthorizationRequestValidationKind.ClientError,
      reason: AuthorizationClientErrorReason.InvalidClientId,
    };

  const { redirect_uri: redirectUri } = parameters;
  if (
    typeof redirectUri !== "string" ||
    redirectUri.length > MAX_URL_LENGTH ||
    !matchRedirectUri([DESKTOP_COMPANION_REDIRECT_URI], redirectUri)
  )
    return {
      kind: AuthorizationRequestValidationKind.ClientError,
      reason: AuthorizationClientErrorReason.InvalidRedirectUri,
    };

  const redirectError = (
    error: AuthorizationErrorCode,
    description: string,
    state: string | undefined,
  ): AuthorizationRequestValidation => ({
    kind: AuthorizationRequestValidationKind.RedirectError,
    redirectUri,
    error,
    description,
    state,
  });

  const state = z
    .string()
    .max(MAX_STATE_LENGTH)
    .optional()
    .safeParse(parameters.state);
  // A state that is not valid does not go back to the client
  if (!state.success)
    return redirectError(
      AuthorizationErrorCode.InvalidRequest,
      "The state parameter is not valid",
      undefined,
    );

  if (typeof parameters.response_type !== "string")
    return redirectError(
      AuthorizationErrorCode.InvalidRequest,
      "The response_type parameter is missing or repeated",
      state.data,
    );

  if (parameters.response_type !== "code")
    return redirectError(
      AuthorizationErrorCode.UnsupportedResponseType,
      "Only the response type code is supported",
      state.data,
    );

  const request = authorizationRequestSchema.safeParse(parameters);
  if (!request.success)
    return redirectError(
      AuthorizationErrorCode.InvalidRequest,
      `The ${request.error.issues[0]?.path.join(".")} parameter is missing or not valid`,
      state.data,
    );

  const { scope, resource, code_challenge: codeChallenge } = request.data;
  if (scope !== undefined && scope !== REMOTE_CONTROL_PROGRAM_SCOPE)
    return redirectError(
      AuthorizationErrorCode.InvalidScope,
      `The supported scope is ${REMOTE_CONTROL_PROGRAM_SCOPE}`,
      state.data,
    );

  if (
    resource !== undefined &&
    resource !== context.urls.remoteControlProgramResourceUrl.href
  )
    return redirectError(
      AuthorizationErrorCode.InvalidTarget,
      "The client cannot get tokens for this resource",
      state.data,
    );

  return {
    kind: AuthorizationRequestValidationKind.Valid,
    redirectUri,
    codeChallenge,
    state: state.data,
  };
};

/**
 * Call it only with a redirect URI that `validateAuthorizationRequest()`
 * accepted. `iss` tells the client which server answers (RFC 9207).
 */
export const buildAuthorizationResponseUrl = (
  context: Pick<ApplicationContext, "urls">,
  redirectUri: string,
  parameters: Readonly<Record<string, string | undefined>>,
) => {
  const url = new URL(redirectUri);

  for (const [name, value] of Object.entries(parameters))
    if (value !== undefined) url.searchParams.set(name, value);

  url.searchParams.set("iss", context.urls.issuer);

  return url.href;
};
