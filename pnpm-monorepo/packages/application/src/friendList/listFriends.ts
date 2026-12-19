import {
  isCurrentStateStale,
  MAXIMUM_WATCHED_OWNERS,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError } from "../errors.js";
import {
  listLiveSharingOwners,
  readCurrentStates,
  RemoteControlProgramErrorMessage,
} from "../remoteControlProgram/index.js";
import { FRIEND_LIST_CAPABILITY_IDS } from "./friendListCapabilities.js";

/** The open friend list watches the states of the viewer together with the friends */
const MAXIMUM_LISTED_FRIENDS = MAXIMUM_WATCHED_OWNERS - 1;

/** A citizen who shares live data of the game with the viewer, or the viewer */
export interface Friend {
  readonly citizen: CitizenReference;
  /**
   * The game of the citizen sends data now: at least one of the states that
   * the viewer can read is not stale
   */
  readonly isActive: boolean;
}

export interface FriendList {
  readonly viewer: Friend;
  /** Without the viewer, sorted by the handle */
  readonly friends: Friend[];
  /** True when more citizens share than the list contains */
  readonly hasMoreFriends: boolean;
}

/**
 * The viewer and the other citizens who share the live data of a state of
 * the friend list with the viewer, and whether they are active. The shell
 * reads it at an interval for its badge, thus it gives no values of the
 * states: only the open popover watches them (see `watchFriendStates()`).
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
  // The use case refuses an actor without a citizen
  if (!actor.citizen)
    throw new ForbiddenError(RemoteControlProgramErrorMessage.CitizenMissing);

  const viewer = { id: actor.citizen.id, handle: actor.citizen.handle };
  const friends = owners
    .slice(0, MAXIMUM_LISTED_FRIENDS)
    .map(({ citizen }) => citizen);

  const { states, serverTime } = await readCurrentStates(context, actor, {
    owner_citizen_ids: [viewer, ...friends].map(({ id }) => id),
    capability_ids: [...FRIEND_LIST_CAPABILITY_IDS],
  });
  const activeCitizenIds = new Set(
    states.flatMap(({ ownerId, state }) =>
      state !== null && !isCurrentStateStale(state, serverTime)
        ? [ownerId]
        : [],
    ),
  );

  const toFriend = (citizen: CitizenReference): Friend => ({
    citizen,
    isActive: activeCitizenIds.has(citizen.id),
  });

  return {
    viewer: toFriend(viewer),
    friends: friends.map(toFriend),
    hasMoreFriends: hasMoreOwners || owners.length > friends.length,
  };
};
