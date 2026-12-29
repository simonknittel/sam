import "server-only";

import { getUnleashFlagForUser } from "@/modules/common/utils/getUnleashFlag";
import { UNLEASH_FLAG } from "@/modules/common/utils/UNLEASH_FLAG";
import type { DesktopCompanionSignIn } from "@sam-monorepo/api-contract";
import {
  canSeeAnyRole,
  listOwnDesktopCompanionSignIns,
  listOwnShareGrants,
  MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER,
  requireRemoteControlProgramUse,
  type Actor,
  type ApplicationContext,
  type OwnShareGrant,
} from "@sam-monorepo/application";

/** The data of the server for the sections of the sharing popover */
export interface SharingPopover {
  /** The active grants, also the grants that start in the future. The newest first. */
  readonly grants: OwnShareGrant[];
  /** `createShareGrant()` refuses a new grant at this count of active grants */
  readonly maximumActiveGrantCount: number;
  /** The citizen picker of the form reads all citizens, which needs `citizen;read` */
  readonly canChooseCitizen: boolean;
  /** The form offers the grantee kind "role" only when the owner can see a role */
  readonly canChooseRole: boolean;
  /**
   * The event picker of the grantee kind "event_participants" reads the
   * events, which needs `event;read` (see `listShareableEvents()`)
   */
  readonly canChooseEvent: boolean;
  /** The newest first, each with its online state */
  readonly desktopCompanionSignIns: DesktopCompanionSignIn[];
  /**
   * The flag of the soft launch, for the user of the request: the sub-tab of
   * the desktop companion offers its download only to these users
   */
  readonly canDownloadDesktopCompanion: boolean;
}

/**
 * The reads of the sharing popover for the owner (the actor)
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen, or
 * for an admin who assumes the user (`RemoteControlProgramErrorMessage`)
 */
export const getSharingPopover = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<SharingPopover> => {
  // The two lists need only a citizen
  requireRemoteControlProgramUse(actor);

  const [{ grants }, { signIns }, canDownloadDesktopCompanion] =
    await Promise.all([
      listOwnShareGrants(context, actor),
      listOwnDesktopCompanionSignIns(context, actor),
      getUnleashFlagForUser(
        UNLEASH_FLAG.EnableDesktopCompanionDownload,
        actor.userId,
      ),
    ]);

  return {
    grants,
    desktopCompanionSignIns: signIns,
    canDownloadDesktopCompanion,
    maximumActiveGrantCount: MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER,
    canChooseCitizen: actor.authorize("citizen", "read"),
    canChooseRole: canSeeAnyRole(actor),
    canChooseEvent: actor.authorize("event", "read"),
  };
};
