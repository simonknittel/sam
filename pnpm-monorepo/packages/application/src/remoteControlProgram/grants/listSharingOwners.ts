import { CapabilityId, type ReadAccessGrants } from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { CitizenReference } from "../../citizenReference.js";
import type { ApplicationContext } from "../../context.js";
import { withSpan } from "../../withSpan.js";
import { loadReadAccessOfViewerToCapability } from "../access/loadReadAccess.js";
import { requireViewerReadAccess } from "../access/requireViewerReadAccess.js";
import { loadListedOwnerCitizens } from "./listedOwnerCitizens.js";

export const listSharingOwnersInputSchema = z.object({
  capability_id: z.enum(CapabilityId),
});

export type ListSharingOwnersInput = z.output<
  typeof listSharingOwnersInputSchema
>;

/**
 * An owner and the grants that give the viewer access (decision 30).
 * `getVisibleTimeRanges()` of the domain gives the data of a time.
 */
export interface SharingOwner extends ReadAccessGrants {
  readonly citizen: CitizenReference;
}

export interface SharingOwners {
  /** Sorted by the handle */
  readonly owners: SharingOwner[];
  /** True when more owners share than the list contains */
  readonly hasMoreOwners: boolean;
}

/**
 * The other owners whose data of the capability the actor (the viewer) can
 * read now, through a valid live grant or history grant, with the grants of
 * each owner: for example the citizens whose log entries the Log Analyzer
 * can show. The viewer is not in the list.
 *
 * @throws ForbiddenError when the actor has no citizen or is an admin who
 * assumes the user, or when the viewer cannot read the capability at all: a
 * switch is off, or `remoteControlProgram;use` is missing
 * (`RemoteControlProgramErrorMessage`)
 */
export const listSharingOwners = (
  context: ApplicationContext,
  actor: Actor,
  input: ListSharingOwnersInput,
): Promise<SharingOwners> =>
  withSpan(context, "listSharingOwners", async () => {
    const { viewer, accessByOwnerCitizenId } =
      await loadReadAccessOfViewerToCapability(context, actor, {
        capabilityId: input.capability_id,
      });
    requireViewerReadAccess(accessByOwnerCitizenId);

    const grantsByOwnerCitizenId = new Map(
      Array.from(accessByOwnerCitizenId).flatMap(([ownerCitizenId, access]) =>
        ownerCitizenId !== viewer.citizenId && access.isGranted
          ? [
              [
                ownerCitizenId,
                {
                  liveTimeRange: access.liveTimeRange,
                  hasHistory: access.hasHistory,
                },
              ] as const,
            ]
          : [],
      ),
    );
    const { citizens, hasMoreOwners } = await loadListedOwnerCitizens(context, [
      ...grantsByOwnerCitizenId.keys(),
    ]);

    return {
      owners: citizens.flatMap((citizen) => {
        const grants = grantsByOwnerCitizenId.get(citizen.id);

        return grants ? [{ citizen, ...grants }] : [];
      }),
      hasMoreOwners,
    };
  });
