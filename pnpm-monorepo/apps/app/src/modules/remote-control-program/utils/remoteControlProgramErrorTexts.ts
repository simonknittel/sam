import "server-only";

import type { ApplicationErrorTexts } from "@/modules/application";
import {
  MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER,
  RemoteControlProgramErrorMessage,
  ShareGrantErrorMessage,
} from "@sam-monorepo/application";
import { LIVE_WINDOW_HOURS } from "@sam-monorepo/domain";

/**
 * The texts of the actions and the procedures of the sharing popover for
 * the errors of the use cases. Only the server imports this module, because
 * it loads the `application` package. A message without a text gets the
 * common text of its error class.
 */
export const REMOTE_CONTROL_PROGRAM_ERROR_TEXTS: ApplicationErrorTexts = {
  [RemoteControlProgramErrorMessage.CitizenMissing]:
    "Dein Account ist mit keinem Citizen verknüpft.",
  [RemoteControlProgramErrorMessage.AssumedUser]:
    "Mit „Assume user“ kannst du das Remote Control Program nicht nutzen.",
  [RemoteControlProgramErrorMessage.PermissionMissing]:
    "Dir fehlt die Berechtigung „Remote Control Program nutzen“.",
};

export const DESKTOP_COMPANION_SIGN_IN_ERROR_TEXTS: ApplicationErrorTexts = {
  ...REMOTE_CONTROL_PROGRAM_ERROR_TEXTS,
  [RemoteControlProgramErrorMessage.DesktopCompanionSignInNotFound]:
    "Diese Anmeldung gibt es nicht mehr.",
};

export const SHARE_GRANT_ERROR_TEXTS: ApplicationErrorTexts = {
  ...REMOTE_CONTROL_PROGRAM_ERROR_TEXTS,
  [ShareGrantErrorMessage.GranteeIsOwner]:
    "Für dich selbst brauchst du keine Freigabe.",
  [ShareGrantErrorMessage.GranteeCitizenNotFound]:
    "Diesen Citizen gibt es nicht mehr.",
  [ShareGrantErrorMessage.GranteeRoleNotFound]:
    "Eine der Rollen gibt es nicht, oder du kannst sie nicht sehen.",
  [ShareGrantErrorMessage.ExcludedCitizenNotFound]:
    "Einen der ausgenommenen Citizens gibt es nicht mehr.",
  [ShareGrantErrorMessage.GranteeEventNotFound]:
    "Dieses Event gibt es nicht mehr, oder du bist nicht mehr dabei.",
  [ShareGrantErrorMessage.GranteeEventEnded]: "Dieses Event ist schon vorbei.",
  [ShareGrantErrorMessage.GranteeKindNeedsLiveGrant]:
    "Event-Teilnehmer bekommen nur Live-Freigaben.",
  [ShareGrantErrorMessage.ValidityPresetNeedsEvent]:
    "„Bis zum Ende des Events“ gibt es nur für Event-Teilnehmer.",
  [ShareGrantErrorMessage.ValidityTimeNotValid]:
    "Der Start oder das Ende ist ungültig.",
  [ShareGrantErrorMessage.ValidityEndNotAfterStart]:
    "Das Ende muss nach dem Start liegen.",
  [ShareGrantErrorMessage.ValidityEndNotInFuture]:
    "Das Ende muss in der Zukunft liegen.",
  [ShareGrantErrorMessage.ValidityStartBeforeLiveWindow]: `Der Start darf höchstens ${LIVE_WINDOW_HOURS} Stunden in der Vergangenheit liegen. Ältere Daten gibst du mit einer Verlaufsfreigabe frei.`,
  [ShareGrantErrorMessage.TooManyActiveGrants]: `Du hast schon ${MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER} aktive Freigaben. Widerrufe zuerst eine Freigabe.`,
  [ShareGrantErrorMessage.GrantNotFound]: "Diese Freigabe gibt es nicht mehr.",
};
