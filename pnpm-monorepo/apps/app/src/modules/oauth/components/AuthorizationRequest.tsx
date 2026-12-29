import {
  AuthorizationRequestValidationKind,
  buildAuthorizationResponseUrl,
  validateAuthorizationRequest,
  type AuthorizationRequestParameters,
} from "@sam-monorepo/application";
import {
  getClientErrorMessage,
  getRedirectErrorMessage,
} from "../utils/consent";
import { getLoginContext } from "../utils/getLoginContext";
import { AuthorizationConsent } from "./AuthorizationConsent";
import { AuthorizationNotice } from "./AuthorizationNotice";

interface Props {
  readonly parameters: AuthorizationRequestParameters;
  readonly isAssumedUser: boolean;
}

/**
 * A request with a valid client and redirect URI, but with other invalid
 * parameters, gets a link back to the client with the error (RFC 6749 section
 * 4.1.2.1)
 */
export const AuthorizationRequest = ({ parameters, isAssumedUser }: Props) => {
  const context = getLoginContext();
  const validation = validateAuthorizationRequest(context, parameters);

  switch (validation.kind) {
    case AuthorizationRequestValidationKind.Valid:
      return (
        <AuthorizationConsent
          validation={validation}
          isAssumedUser={isAssumedUser}
        />
      );

    case AuthorizationRequestValidationKind.ClientError:
      return (
        <AuthorizationNotice
          message={getClientErrorMessage(validation.reason)}
        />
      );

    case AuthorizationRequestValidationKind.RedirectError:
      return (
        <AuthorizationNotice
          message={getRedirectErrorMessage(validation.description)}
          errorResponseUrl={buildAuthorizationResponseUrl(
            context,
            validation.redirectUri,
            {
              error: validation.error,
              error_description: validation.description,
              state: validation.state,
            },
          )}
        />
      );

    default:
      throw new Error(`Unknown validation kind: ${validation satisfies never}`);
  }
};
