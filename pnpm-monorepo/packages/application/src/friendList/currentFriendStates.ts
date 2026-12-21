import {
  isCurrentStateStale,
  MAXIMUM_WATCHED_OWNERS,
  type CurrentState,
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

/**
 * The read of the stored states and the open friend list have the viewer
 * together with the friends
 */
const MAXIMUM_LISTED_FRIENDS = MAXIMUM_WATCHED_OWNERS - 1;

export interface CurrentFriendStates {
  readonly viewer: CitizenReference;
  /** Without the viewer, sorted by the handle */
  readonly friends: CitizenReference[];
  /** True when more citizens share than the list contains */
  readonly hasMoreFriends: boolean;
  /**
   * The stored states of the friend list of the viewer and the friends that
   * the viewer can read and that are not stale. The game of an owner with
   * such a state sends data now.
   */
  readonly currentStates: CurrentState[];
}

/**
 * The viewer and the other citizens who share the live data of a state of
 * the friend list with the viewer, with their stored states that are not
 * stale. It reads the stored states only, thus it starts no live lane.
 *
 * @throws ForbiddenError the errors of `listLiveSharingOwners()`
 */
export const readCurrentFriendStates = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<CurrentFriendStates> => {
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

  return {
    viewer,
    friends,
    hasMoreFriends: hasMoreOwners || owners.length > friends.length,
    currentStates: states.flatMap(({ state }) =>
      state !== null && !isCurrentStateStale(state, serverTime) ? [state] : [],
    ),
  };
};
