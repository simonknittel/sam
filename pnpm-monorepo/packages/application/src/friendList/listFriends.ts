import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { readCurrentFriendStates } from "./currentFriendStates.js";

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
 * states: only the open popover watches them (see `watchCurrentStates()`).
 *
 * @throws ForbiddenError the errors of `listOwnersOfViewer()`
 */
export const listFriends = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<FriendList> => {
  const { viewer, friends, hasMoreFriends, currentStates } =
    await readCurrentFriendStates(context, actor, {});
  const activeCitizenIds = new Set(
    currentStates.map(({ owner_id }) => owner_id),
  );

  const toFriend = (citizen: CitizenReference): Friend => ({
    citizen,
    isActive: activeCitizenIds.has(citizen.id),
  });

  return {
    viewer: toFriend(viewer),
    friends: friends.map(({ citizen }) => toFriend(citizen)),
    hasMoreFriends,
  };
};
