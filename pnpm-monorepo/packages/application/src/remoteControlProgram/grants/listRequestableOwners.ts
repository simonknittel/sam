import {
  actionCapabilityIdSchema,
  type GameActionName,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { CitizenReference } from "../../citizenReference.js";
import type { ApplicationContext } from "../../context.js";
import { withSpan } from "../../withSpan.js";
import { loadRequestAccessOfViewerToOwners } from "../access/loadReadAccess.js";
import { requireViewerReadAccess } from "../access/requireViewerReadAccess.js";
import { loadListedOwnerCitizens } from "./listedOwnerCitizens.js";

export const listRequestableOwnersInputSchema = z.object({
  capability_id: actionCapabilityIdSchema,
});

export type ListRequestableOwnersInput = z.output<
  typeof listRequestableOwnersInputSchema
>;

/** An owner whose actions the viewer can request now */
export interface RequestableOwner {
  readonly citizen: CitizenReference;
  /**
   * The game actions that the valid grants for actions of the owner give to
   * the viewer together, at least one, in the order of `GAME_ACTIONS`
   * (decision 67)
   */
  readonly actionNames: GameActionName[];
}

export interface RequestableOwners {
  /** Sorted by the handle */
  readonly owners: RequestableOwner[];
  /** True when more owners give the access than the list contains */
  readonly hasMoreOwners: boolean;
}

/**
 * The other owners whose actions of the capability the actor (the viewer)
 * can request now, through a valid grant for actions (the operation
 * `request`), with the actions of the grants: for example the citizens whose
 * game the Game Telemetry Inspector can control. The viewer is not in the list. Like
 * `listSharingOwners()`, it describes the access and gives no access: each
 * action request checks the grants again (`requestGameAction()`). The local
 * access layer of the runtime of the owner decides later.
 *
 * @throws ForbiddenError when the actor has no citizen or is an admin who
 * assumes the user, or when the viewer cannot request actions at all: a
 * switch is off, or `remoteControlProgram;use` is missing
 * (`RemoteControlProgramErrorMessage`)
 */
export const listRequestableOwners = (
  context: ApplicationContext,
  actor: Actor,
  input: ListRequestableOwnersInput,
): Promise<RequestableOwners> =>
  withSpan(context, "listRequestableOwners", async () => {
    const { viewer, accessByOwnerCitizenId } =
      await loadRequestAccessOfViewerToOwners(context, actor, {
        capabilityId: input.capability_id,
      });
    requireViewerReadAccess(accessByOwnerCitizenId);

    const actionNamesByOwnerCitizenId = new Map(
      Array.from(accessByOwnerCitizenId).flatMap(([ownerCitizenId, access]) =>
        ownerCitizenId !== viewer.citizenId && access.isGranted
          ? [[ownerCitizenId, access.actionNames] as const]
          : [],
      ),
    );
    const { citizens, hasMoreOwners } = await loadListedOwnerCitizens(
      context,
      Array.from(actionNamesByOwnerCitizenId.keys()),
    );

    return {
      owners: citizens.map((citizen) => ({
        citizen,
        actionNames: [...(actionNamesByOwnerCitizenId.get(citizen.id) ?? [])],
      })),
      hasMoreOwners,
    };
  });
