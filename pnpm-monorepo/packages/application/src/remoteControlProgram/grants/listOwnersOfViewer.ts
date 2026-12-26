import {
  ACTIVE_CITIZEN_WHERE,
  MAXIMUM_WATCHED_OWNERS,
  type ActionCapabilityId,
  type CapabilityId,
  type GameActionName,
  type ReadableCapabilityId,
  type ReadAccessGrants,
} from "@sam-monorepo/domain";
import type { Actor } from "../../actor.js";
import type { CitizenReference } from "../../citizenReference.js";
import type { ApplicationContext } from "../../context.js";
import { withSpan } from "../../withSpan.js";
import {
  loadReadAccessOfViewer,
  loadRequestAccessOfViewer,
} from "../access/loadReadAccess.js";
import { requireRemoteControlProgramCitizen } from "../access/remoteControlProgramPermissions.js";
import { requireViewerReadAccess } from "../access/requireViewerReadAccess.js";

/**
 * The owners with a grant to "everyone" share with each viewer, thus the list
 * grows with the owners who use the Remote Control Program. A consumer can
 * watch each owner of the list.
 */
const MAXIMUM_LISTED_OWNERS = MAXIMUM_WATCHED_OWNERS;

export interface ListOwnersOfViewerInput {
  /** The list tells the valid grants of each owner on these capabilities */
  readonly capabilityIds: readonly ReadableCapabilityId[];
  /**
   * The list tells the game actions that the valid grants for actions of
   * each owner give
   */
  readonly actionCapabilityId?: ActionCapabilityId;
  /**
   * The capabilities whose valid grant lists an owner: a live grant or a
   * history grant on a capability of `capabilityIds`, or a grant for actions
   * of `actionCapabilityId`. Default: all of them. A grant on a different
   * capability of the input only adds to the data of a listed owner.
   */
  readonly listingCapabilityIds?: readonly CapabilityId[];
  /** Only a live grant on a capability of `capabilityIds` lists an owner */
  readonly isLiveOnly?: boolean;
}

/**
 * An owner and the access that its grants give to the viewer now (decision
 * 30). The data describes the grants and gives no access: each read and each
 * action request checks the grants again (decision 45).
 */
export interface OwnerOfViewer {
  readonly citizen: CitizenReference;
  /**
   * The grants of each capability of the input with a valid live grant or
   * history grant. `getVisibleTimeRanges()` of the domain gives the data of
   * a time.
   */
  readonly grantsByCapabilityId: ReadonlyMap<
    ReadableCapabilityId,
    ReadAccessGrants
  >;
  /**
   * The game actions that the valid grants for actions give together, in the
   * order of `GAME_ACTIONS` (decision 67). Empty without a grant for actions.
   */
  readonly actionNames: GameActionName[];
}

export interface OwnersOfViewer {
  readonly viewer: CitizenReference;
  /** The other owners, sorted by the handle. A deleted citizen is not in the list. */
  readonly owners: OwnerOfViewer[];
  /** True when more owners give the access than the list contains */
  readonly hasMoreOwners: boolean;
}

/** The citizens of the owners, sorted by the handle, up to the maximum */
const loadListedOwnerCitizens = async (
  context: ApplicationContext,
  ownerCitizenIds: ReadonlySet<string>,
) => {
  if (ownerCitizenIds.size === 0) return { citizens: [], hasMoreOwners: false };

  const citizens = await context.prisma.citizen.findMany({
    where: { id: { in: [...ownerCitizenIds] }, ...ACTIVE_CITIZEN_WHERE },
    orderBy: [{ handle: { sort: "asc", nulls: "last" } }, { id: "asc" }],
    take: MAXIMUM_LISTED_OWNERS + 1,
    select: { id: true, handle: true },
  });

  return {
    citizens: citizens.slice(0, MAXIMUM_LISTED_OWNERS),
    hasMoreOwners: citizens.length > MAXIMUM_LISTED_OWNERS,
  };
};

/**
 * The viewer (the actor) and the other owners whose data or actions the
 * viewer can read or request now, with the access of each owner: for
 * example the citizens whose log entries the Log Analyzer can show. A
 * consumer uses it to show the owners and to tell why data is missing. One
 * query for the grants of the reads, one for the grants for actions, and one
 * for the citizens: the access of each listed owner is complete, also with
 * more owners than the list contains.
 *
 * @throws ForbiddenError when the actor has no citizen or is an admin who
 * assumes the user, or when the viewer cannot read a capability or request
 * the actions at all: a switch is off, or `remoteControlProgram;use` is
 * missing (`RemoteControlProgramErrorMessage`)
 */
export const listOwnersOfViewer = (
  context: ApplicationContext,
  actor: Actor,
  {
    capabilityIds,
    actionCapabilityId,
    listingCapabilityIds,
    isLiveOnly = false,
  }: ListOwnersOfViewerInput,
): Promise<OwnersOfViewer> =>
  withSpan(context, "listOwnersOfViewer", async () => {
    const viewer = requireRemoteControlProgramCitizen(actor);
    const isListing = (capabilityId: CapabilityId) =>
      !listingCapabilityIds || listingCapabilityIds.includes(capabilityId);

    const [readAccess, requestAccess] = await Promise.all([
      loadReadAccessOfViewer(context, actor, { capabilityIds }),
      actionCapabilityId &&
        loadRequestAccessOfViewer(context, actor, {
          capabilityId: actionCapabilityId,
        }),
    ]);

    const listedOwnerCitizenIds = new Set<string>();
    const grantsByOwnerCitizenId = new Map<
      string,
      Map<ReadableCapabilityId, ReadAccessGrants>
    >();
    for (const capabilityId of capabilityIds) {
      const accessByOwnerCitizenId =
        readAccess.accessByCapabilityId.get(capabilityId);
      if (!accessByOwnerCitizenId) continue;
      requireViewerReadAccess(accessByOwnerCitizenId);

      for (const [ownerCitizenId, access] of accessByOwnerCitizenId) {
        if (ownerCitizenId === viewer.id || !access.isGranted) continue;

        const grants =
          grantsByOwnerCitizenId.get(ownerCitizenId) ??
          new Map<ReadableCapabilityId, ReadAccessGrants>();
        grants.set(capabilityId, {
          liveTimeRange: access.liveTimeRange,
          hasHistory: access.hasHistory,
        });
        grantsByOwnerCitizenId.set(ownerCitizenId, grants);
        if (
          isListing(capabilityId) &&
          (!isLiveOnly || access.liveTimeRange !== null)
        )
          listedOwnerCitizenIds.add(ownerCitizenId);
      }
    }

    const actionNamesByOwnerCitizenId = new Map<string, GameActionName[]>();
    if (actionCapabilityId && requestAccess) {
      requireViewerReadAccess(requestAccess.accessByOwnerCitizenId);

      for (const [
        ownerCitizenId,
        access,
      ] of requestAccess.accessByOwnerCitizenId) {
        if (ownerCitizenId === viewer.id || !access.isGranted) continue;

        actionNamesByOwnerCitizenId.set(ownerCitizenId, [
          ...access.actionNames,
        ]);
        if (isListing(actionCapabilityId))
          listedOwnerCitizenIds.add(ownerCitizenId);
      }
    }

    const { citizens, hasMoreOwners } = await loadListedOwnerCitizens(
      context,
      listedOwnerCitizenIds,
    );

    return {
      viewer: { id: viewer.id, handle: viewer.handle },
      owners: citizens.map((citizen) => ({
        citizen,
        grantsByCapabilityId:
          grantsByOwnerCitizenId.get(citizen.id) ?? new Map(),
        actionNames: actionNamesByOwnerCitizenId.get(citizen.id) ?? [],
      })),
      hasMoreOwners,
    };
  });
