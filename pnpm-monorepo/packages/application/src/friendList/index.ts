/**
 * The friend list of the topbar: a consumer of the states of the Remote
 * Control Program. It has no permission of its own: the use cases of the
 * Remote Control Program apply its switch, its permission and the grants.
 */
export { listFriends, type Friend, type FriendList } from "./listFriends.js";
export {
  watchFriendStates,
  watchFriendStatesInputSchema,
  type WatchFriendStatesInput,
} from "./watchFriendStates.js";
