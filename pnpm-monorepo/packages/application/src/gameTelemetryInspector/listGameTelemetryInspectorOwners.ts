import {
  CapabilityId,
  STATE_CAPABILITY_IDS,
  type GameActionName,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { listOwnersOfViewer } from "../remoteControlProgram/index.js";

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

/**
 * The viewer and the other owners whose Game Telemetry the viewer can
 * inspect now (see `listOwnersOfViewer()`): an owner who shares the live data
 * of a state of the Game Telemetry with the viewer, or whose grant for
 * actions names the viewer, with the actions of these grants. The Inspector
 * shows only live data, thus a history grant alone does not list an owner.
 *
 * @throws ForbiddenError the errors of `listOwnersOfViewer()`
 */
export const listGameTelemetryInspectorOwners = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<GameTelemetryInspectorOwners> => {
  const { viewer, owners, hasMoreOwners } = await listOwnersOfViewer(
    context,
    actor,
    {
      capabilityIds: STATE_CAPABILITY_IDS,
      actionCapabilityId: CapabilityId.GameActions,
      isLiveOnly: true,
    },
  );

  return {
    viewer,
    owners: owners.map(({ citizen, grantsByCapabilityId, actionNames }) => ({
      citizen,
      liveCapabilityIds: STATE_CAPABILITY_IDS.filter(
        (capabilityId) =>
          (grantsByCapabilityId.get(capabilityId)?.liveTimeRange ?? null) !==
          null,
      ),
      actionNames,
    })),
    hasMoreOwners,
  };
};
