import { getRequestActor } from "@/modules/application";
import { Tile } from "@/modules/common/components/Tile";
import {
  canUseOAuthResource,
  DESKTOP_COMPANION_CLIENT_NAME,
  OAuthResource,
  toDesktopCompanionActor,
  type ValidAuthorizationRequest,
} from "@sam-monorepo/application";
import {
  ASSUMED_USER_MESSAGE,
  CONSENT_UNAVAILABLE_MESSAGE,
  isConsentAvailable,
  PERMISSION_MISSING_MESSAGE,
  toConsentFormParameters,
} from "../utils/consent";
import { getLoginContext } from "../utils/getLoginContext";
import { AuthorizationNotice } from "./AuthorizationNotice";
import { DesktopCompanionConsentDecision } from "./DesktopCompanionConsentDecision";

interface Props {
  readonly validation: ValidAuthorizationRequest;
  readonly isAssumedUser: boolean;
}

export const AuthorizationConsent = async ({
  validation,
  isAssumedUser,
}: Props) => {
  if (!(await isConsentAvailable()))
    return <AuthorizationNotice message={CONSENT_UNAVAILABLE_MESSAGE} />;

  if (isAssumedUser)
    return <AuthorizationNotice message={ASSUMED_USER_MESSAGE} />;

  const actor = toDesktopCompanionActor(await getRequestActor());
  if (!canUseOAuthResource(actor, OAuthResource.RemoteControlProgram))
    return <AuthorizationNotice message={PERMISSION_MISSING_MESSAGE} />;

  return (
    <Tile heading="Zugriff erlauben" childrenClassName="flex flex-col gap-4">
      <div>
        <p className="text-sm text-neutral-500">
          Der SAM Desktop Companion möchte sich mit deinem Account bei SAM
          anmelden:
        </p>
        <p className="mt-1 text-2xl font-bold wrap-break-word">
          {DESKTOP_COMPANION_CLIENT_NAME}
        </p>
        <p className="break-all">{getLoginContext().urls.baseUrl.host}</p>
      </div>

      <DesktopCompanionConsentDecision
        parameters={toConsentFormParameters(validation)}
      />

      <p className="text-right text-sm break-all text-neutral-500">
        Du wirst weitergeleitet zu {new URL(validation.redirectUri).host}
      </p>
    </Tile>
  );
};
