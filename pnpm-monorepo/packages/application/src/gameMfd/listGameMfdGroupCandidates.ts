import {
  CapabilityId,
  isOutsideOfUniverse,
  type CurrentState,
  type GameActionName,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { readCurrentFriendStates } from "../friendList/currentFriendStates.js";
import {
  listRequestableOwners,
  requireRemoteControlProgramUse,
} from "../remoteControlProgram/index.js";
import { withSpan } from "../withSpan.js";

/**
 * A citizen whom a group widget can list. The fields describe the grants and
 * the stored states, and give no access: each read and each action request
 * checks the grants again.
 */
export interface GameMfdGroupCandidate {
  readonly citizen: CitizenReference;
  /**
   * The actions of the valid grants for actions of the citizen to the
   * viewer, in the order of `GAME_ACTIONS`. Empty without such a grant.
   */
  readonly actionNames: GameActionName[];
  /**
   * A stored state of the friend list that is not stale (the rule of
   * `listFriends()`)
   */
  readonly isOnline: boolean;
  /**
   * Both games send data now and are in the universe, and both stored
   * shards are known and equal
   */
  readonly isOnSameShard: boolean;
}

export interface GameMfdGroupCandidates {
  /** Without the viewer, sorted by the handle */
  readonly candidates: GameMfdGroupCandidate[];
  /** True when more citizens share than the list contains */
  readonly hasMoreCandidates: boolean;
  /**
   * The game of the viewer sends data now and is in the universe, and the
   * stored shard of the viewer is known
   */
  readonly hasViewerShard: boolean;
}

/**
 * The shard of a game in the universe. In the main menu and in a loading
 * screen, the last shard is no longer correct. Null without the debug info
 * of the game.
 */
const getUniverseShard = (state: CurrentState): string | null =>
  state.capability_id === CapabilityId.GameSession &&
  !isOutsideOfUniverse(state.value.state)
    ? (state.value.debug?.shard ?? null)
    : null;

/**
 * The citizens whom the group widgets of the Game MFD can list: the citizens
 * of the friend list (`readCurrentFriendStates()`), with the actions that
 * their grants give to the viewer (`listRequestableOwners()`), and whether
 * their game sends data now and is on the shard of the viewer. The view reads
 * it at an interval. It reads only the stored states and creates no watch
 * lease, thus a citizen whom no widget shows causes no traffic of the live
 * lane. A change of a grant for actions sends no realtime event, thus the
 * next read gives the new actions.
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen,
 * for an admin who assumes the user, or when the switch turned off the
 * Remote Control Program (the message of `RemoteControlProgramErrorMessage`)
 */
export const listGameMfdGroupCandidates = (
  context: ApplicationContext,
  actor: Actor,
): Promise<GameMfdGroupCandidates> =>
  withSpan(context, "listGameMfdGroupCandidates", async () => {
    requireRemoteControlProgramUse(actor);

    const [
      { viewer, friends, hasMoreFriends, currentStates },
      requestableOwners,
    ] = await Promise.all([
      readCurrentFriendStates(context, actor),
      listRequestableOwners(context, actor, {
        capability_id: CapabilityId.GameActions,
      }),
    ]);

    const onlineCitizenIds = new Set(
      currentStates.map(({ owner_id }) => owner_id),
    );
    const shardsByCitizenId = new Map(
      currentStates.flatMap((state) => {
        const shard = getUniverseShard(state);
        return shard === null ? [] : [[state.owner_id, shard] as const];
      }),
    );
    const viewerShard = shardsByCitizenId.get(viewer.id) ?? null;
    const actionNamesByCitizenId = new Map(
      requestableOwners.owners.map(({ citizen, actionNames }) => [
        citizen.id,
        actionNames,
      ]),
    );

    return {
      candidates: friends.map((citizen) => ({
        citizen,
        actionNames: [...(actionNamesByCitizenId.get(citizen.id) ?? [])],
        isOnline: onlineCitizenIds.has(citizen.id),
        isOnSameShard:
          viewerShard !== null &&
          shardsByCitizenId.get(citizen.id) === viewerShard,
      })),
      hasMoreCandidates: hasMoreFriends,
      hasViewerShard: viewerShard !== null,
    };
  });
