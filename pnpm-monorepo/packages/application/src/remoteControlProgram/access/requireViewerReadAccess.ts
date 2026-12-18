import {
  ReadAccessRefusal,
  type EffectiveReadAccess,
  type EffectiveRequestAccess,
} from "@sam-monorepo/domain";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "./remoteControlProgramErrors.js";

const REFUSAL_MESSAGES: Readonly<
  Record<ReadAccessRefusal, RemoteControlProgramErrorMessage>
> = {
  [ReadAccessRefusal.ProgramTurnedOff]:
    RemoteControlProgramErrorMessage.ProgramTurnedOff,
  [ReadAccessRefusal.RemoteControlProgramPermissionMissing]:
    RemoteControlProgramErrorMessage.PermissionMissing,
  [ReadAccessRefusal.NoValidGrant]:
    RemoteControlProgramErrorMessage.NoValidGrant,
};

/**
 * Refuses a read that the viewer cannot do at all. A refusal other than
 * `no_valid_grant` comes from the switch or from the permission of the
 * viewer, thus it applies to all owners. A missing grant of an owner only
 * hides the data of this owner. The access to the actions has the same
 * refusals.
 *
 * @throws ForbiddenError with the message of the refusal
 */
export const requireViewerReadAccess = (
  accessByOwnerCitizenId: ReadonlyMap<
    string,
    EffectiveReadAccess | EffectiveRequestAccess
  >,
) => {
  for (const access of accessByOwnerCitizenId.values())
    if (!access.isGranted && access.refusal !== ReadAccessRefusal.NoValidGrant)
      throw new ForbiddenError(REFUSAL_MESSAGES[access.refusal]);
};
