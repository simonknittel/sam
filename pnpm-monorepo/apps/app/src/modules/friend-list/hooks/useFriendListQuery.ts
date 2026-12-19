import { api } from "@/trpc/react";

/**
 * The trigger is on each page, thus the badge needs only this small read. A
 * hidden tab reads nothing. The interval is the stale time of the states.
 */
const READ_INTERVAL_MILLISECONDS = 30_000;

/** The viewer and the citizens who share live data with the viewer, and who of them is active */
export const useFriendListQuery = (isEnabled: boolean) =>
  api.friendList.listFriends.useQuery(undefined, {
    enabled: isEnabled,
    refetchInterval: READ_INTERVAL_MILLISECONDS,
    retry: false,
  });

export type FriendListQuery = ReturnType<typeof useFriendListQuery>;
