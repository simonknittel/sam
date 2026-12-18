import {
  CapabilityId,
  MAXIMUM_WATCHED_OWNERS,
  STATE_CAPABILITY_IDS,
  type GameActionName,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError } from "../errors.js";
import {
  listRequestableOwners,
  listSharingOwners,
  RemoteControlProgramErrorMessage,
} from "../remoteControlProgram/index.js";

/**
 * An owner whose Game Telemetry the viewer can inspect now. The fields
 * describe the grants and give no access: each read and each action request
 * checks the grants again (decision 45 of
 * `docs/architecture/remote-control-program/README.md`).
 */
export interface GameTelemetryInspectorOwner {
  readonly citizen: CitizenReference;
  /**
   * The states whose live data a valid live grant gives to the viewer, in
   * the order of the catalog. Empty when the owner gives only actions.
   */
  readonly liveCapabilityIds: StateCapabilityId[];
  /**
   * The game actions that the valid grants for actions (`game_actions`) that
   * name the viewer give together, in the order of `GAME_ACTIONS` (decision
   * 67). Empty when the owner gives only data.
   */
  readonly actionNames: GameActionName[];
}

export interface GameTelemetryInspectorOwners {
  readonly viewer: CitizenReference;
  /** The other owners, sorted by the handle */
  readonly owners: GameTelemetryInspectorOwner[];
  /** True when more owners share than the list contains */
  readonly hasMoreOwners: boolean;
}

const compareByHandle = (
  first: GameTelemetryInspectorOwner,
  second: GameTelemetryInspectorOwner,
) => {
  const firstHandle = first.citizen.handle;
  const secondHandle = second.citizen.handle;
  if (firstHandle !== secondHandle) {
    // Like the order of `listSharingOwners()`: the citizens without a handle last
    if (firstHandle === null) return 1;
    if (secondHandle === null) return -1;
    return firstHandle.localeCompare(secondHandle);
  }

  return first.citizen.id.localeCompare(second.citizen.id);
};

/**
 * The viewer and the other owners whose Game Telemetry the viewer can
 * inspect now: an owner who shares the live data of a state of the Game
 * Telemetry with the viewer (`listSharingOwners()`), or whose grant for
 * actions names the viewer (`listRequestableOwners()`), with the actions of
 * these grants. The Inspector shows only live data, thus a history grant
 * alone does not list an owner.
 *
 * @throws ForbiddenError the errors of `listSharingOwners()` and
 * `listRequestableOwners()`
 */
export const listGameTelemetryInspectorOwners = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<GameTelemetryInspectorOwners> => {
  const [requestableOwners, ...sharingOwnersOfStates] = await Promise.all([
    listRequestableOwners(context, actor, {
      capability_id: CapabilityId.GameActions,
    }),
    ...STATE_CAPABILITY_IDS.map((capabilityId) =>
      listSharingOwners(context, actor, { capability_id: capabilityId }),
    ),
  ]);
  // The use cases refuse an actor without a citizen
  if (!actor.citizen)
    throw new ForbiddenError(RemoteControlProgramErrorMessage.CitizenMissing);

  const ownersByCitizenId = new Map<string, GameTelemetryInspectorOwner>();
  const getOwner = (citizen: CitizenReference) => {
    let owner = ownersByCitizenId.get(citizen.id);
    if (!owner) {
      owner = { citizen, liveCapabilityIds: [], actionNames: [] };
      ownersByCitizenId.set(citizen.id, owner);
    }
    return owner;
  };

  STATE_CAPABILITY_IDS.forEach((capabilityId, index) => {
    for (const { citizen, liveTimeRange } of sharingOwnersOfStates[index]
      ?.owners ?? [])
      if (liveTimeRange !== null)
        getOwner(citizen).liveCapabilityIds.push(capabilityId);
  });
  for (const { citizen, actionNames } of requestableOwners.owners)
    ownersByCitizenId.set(citizen.id, { ...getOwner(citizen), actionNames });

  const owners = Array.from(ownersByCitizenId.values()).sort(compareByHandle);

  return {
    viewer: { id: actor.citizen.id, handle: actor.citizen.handle },
    owners: owners.slice(0, MAXIMUM_WATCHED_OWNERS),
    hasMoreOwners:
      owners.length > MAXIMUM_WATCHED_OWNERS ||
      requestableOwners.hasMoreOwners ||
      sharingOwnersOfStates.some(({ hasMoreOwners }) => hasMoreOwners),
  };
};
