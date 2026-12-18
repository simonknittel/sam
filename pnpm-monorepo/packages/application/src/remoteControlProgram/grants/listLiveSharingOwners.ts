import type { StateCapabilityId } from "@sam-monorepo/domain";
import type { Actor } from "../../actor.js";
import type { CitizenReference } from "../../citizenReference.js";
import type { ApplicationContext } from "../../context.js";
import { withSpan } from "../../withSpan.js";
import { loadReadAccessOfViewer } from "../access/loadReadAccess.js";
import { requireViewerReadAccess } from "../access/requireViewerReadAccess.js";
import { loadListedOwnerCitizens } from "./listedOwnerCitizens.js";

export interface ListLiveSharingOwnersInput {
  /** The states of the consumer, in the order of the output */
  readonly capabilityIds: readonly StateCapabilityId[];
}

export interface LiveSharingOwner {
  readonly citizen: CitizenReference;
  /**
   * The states whose live data a valid live grant gives to the viewer, at
   * least one, in the order of the input
   */
  readonly liveCapabilityIds: StateCapabilityId[];
}

export interface LiveSharingOwners {
  /** Sorted by the handle */
  readonly owners: LiveSharingOwner[];
  /** True when more owners share than the list contains */
  readonly hasMoreOwners: boolean;
}

/**
 * The other owners whose live data of at least one of the states the actor
 * (the viewer) can read now. A history grant alone does not list an owner.
 * The viewer is not in the list. Like `listSharingOwners()`, it describes
 * the grants and gives no access: each read checks the grants again.
 *
 * @throws ForbiddenError when the actor has no citizen or is an admin who
 * assumes the user, or when the viewer cannot read the states at all: the
 * switch is off, or `remoteControlProgram;use` is missing
 * (`RemoteControlProgramErrorMessage`)
 */
export const listLiveSharingOwners = (
  context: ApplicationContext,
  actor: Actor,
  { capabilityIds }: ListLiveSharingOwnersInput,
): Promise<LiveSharingOwners> =>
  withSpan(context, "listLiveSharingOwners", async () => {
    const { viewer, accessByCapabilityId } = await loadReadAccessOfViewer(
      context,
      actor,
      { capabilityIds },
    );

    const liveCapabilityIdsByOwnerId = new Map<string, StateCapabilityId[]>();
    for (const capabilityId of capabilityIds) {
      const accessByOwnerCitizenId = accessByCapabilityId.get(capabilityId);
      if (!accessByOwnerCitizenId) continue;
      requireViewerReadAccess(accessByOwnerCitizenId);

      for (const [ownerCitizenId, access] of accessByOwnerCitizenId) {
        if (
          ownerCitizenId === viewer.citizenId ||
          !access.isGranted ||
          access.liveTimeRange === null
        )
          continue;

        const liveCapabilityIds =
          liveCapabilityIdsByOwnerId.get(ownerCitizenId) ?? [];
        liveCapabilityIds.push(capabilityId);
        liveCapabilityIdsByOwnerId.set(ownerCitizenId, liveCapabilityIds);
      }
    }

    const { citizens, hasMoreOwners } = await loadListedOwnerCitizens(context, [
      ...liveCapabilityIdsByOwnerId.keys(),
    ]);

    return {
      owners: citizens.map((citizen) => ({
        citizen,
        liveCapabilityIds: liveCapabilityIdsByOwnerId.get(citizen.id) ?? [],
      })),
      hasMoreOwners,
    };
  });
