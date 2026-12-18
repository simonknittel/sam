import { isCurrentStateStale } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import {
  listLiveSharingOwners,
  readCurrentStates,
} from "../remoteControlProgram/index.js";
import { FRIEND_LIST_CAPABILITY_IDS } from "./friendListCapabilities.js";

/** A citizen who shares live data of the game with the viewer */
export interface Friend {
  readonly citizen: CitizenReference;
  /**
   * The game of the citizen sends data now: at least one of the states that
   * the viewer can read is not stale
   */
  readonly isActive: boolean;
}

export interface FriendList {
  /** Sorted by the handle */
  readonly friends: Friend[];
  /** True when more citizens share than the list contains */
  readonly hasMoreFriends: boolean;
}

/**
 * The other citizens who share the live data of a state of the friend list
 * with the viewer, and whether they are active. The topbar reads it at an
 * interval for its badge, thus it gives no values of the states: only the
 * open popover watches them (see `watchFriendStates()`).
 *
 * @throws ForbiddenError the errors of `listLiveSharingOwners()`
 */
export const listFriends = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<FriendList> => {
  const { owners, hasMoreOwners } = await listLiveSharingOwners(
    context,
    actor,
    { capabilityIds: FRIEND_LIST_CAPABILITY_IDS },
  );
  if (owners.length === 0) return { friends: [], hasMoreFriends: false };

  const { states, serverTime } = await readCurrentStates(context, actor, {
    owner_citizen_ids: owners.map(({ citizen }) => citizen.id),
    capability_ids: [...FRIEND_LIST_CAPABILITY_IDS],
  });
  const activeCitizenIds = new Set(
    states.flatMap(({ ownerId, state }) =>
      state !== null && !isCurrentStateStale(state, serverTime)
        ? [ownerId]
        : [],
    ),
  );

  return {
    friends: owners.map(({ citizen }) => ({
      citizen,
      isActive: activeCitizenIds.has(citizen.id),
    })),
    hasMoreFriends: hasMoreOwners,
  };
};
