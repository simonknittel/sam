import {
  AuthorizationClientErrorReason,
  getDesktopCompanionClientId,
  type ValidAuthorizationRequest,
} from "@sam-monorepo/application";
import * as z from "zod";
import { getLoginContext } from "./getLoginContext";

/** Not while the kill switch is on, or without the signing key of the tokens */
export const isConsentAvailable = async () => {
  const context = getLoginContext();

  return (
    !(await context.isRemoteControlProgramTurnedOff()) &&
    !!(await context.signingKey())
  );
};

export const CONSENT_UNAVAILABLE_MESSAGE =
  "Die Anmeldung des Desktop Companions ist zurzeit nicht verfügbar.";

/** Also for an admin: the desktop companion never has admin mode */
export const PERMISSION_MISSING_MESSAGE =
  "Du hast keine Berechtigung, das Remote Control Program zu nutzen.";

export const ASSUMED_USER_MESSAGE =
  "Du siehst SAM gerade als ein anderer Benutzer. Beende diese Ansicht, um eine Anwendung mit deinem Account zu verbinden.";

export const getClientErrorMessage = (
  reason: AuthorizationClientErrorReason,
) => {
  switch (reason) {
    case AuthorizationClientErrorReason.InvalidClientId:
      return "Die Anwendung hat keine gültige Client-ID gesendet.";
    case AuthorizationClientErrorReason.InvalidRedirectUri:
      return "Die Anwendung hat eine Weiterleitungsadresse gesendet, die sie nicht registriert hat.";
    default:
      throw new Error(`Unknown reason: ${reason satisfies never}`);
  }
};

/** The description is a short English text without internal data */
export const getRedirectErrorMessage = (description: string) =>
  `Die Anfrage der Anwendung ist ungültig: ${description}`;

export const toConsentFormParameters = ({
  redirectUri,
  codeChallenge,
  state,
}: ValidAuthorizationRequest): Record<string, string> => ({
  response_type: "code",
  client_id: getDesktopCompanionClientId(getLoginContext()),
  redirect_uri: redirectUri,
  code_challenge: codeChallenge,
  code_challenge_method: "S256",
  ...(state !== undefined && { state }),
});

/**
 * The longest valid value of a form field is a URL (see `MAX_URL_LENGTH` of
 * the application package)
 */
const MAX_FORM_FIELD_LENGTH = 2048;

const consentFormFieldSchema = z.string().max(MAX_FORM_FIELD_LENGTH).optional();

/**
 * A field can be missing or not valid: the use case validates them. The limit
 * keeps large values out of the use case.
 */
export const consentFormSchema = z.object({
  response_type: consentFormFieldSchema,
  client_id: consentFormFieldSchema,
  redirect_uri: consentFormFieldSchema,
  code_challenge: consentFormFieldSchema,
  code_challenge_method: consentFormFieldSchema,
  state: consentFormFieldSchema,
});
