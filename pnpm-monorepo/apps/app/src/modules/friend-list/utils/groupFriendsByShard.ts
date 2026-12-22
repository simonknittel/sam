import type { FriendActivity } from "./friendActivity";

export interface ShardGroup<Friend> {
  /** The name of the game. Null for the citizens without a known shard. */
  readonly shard: string | null;
  readonly friends: Friend[];
}

/**
 * The citizens of one shard are together. The largest group comes first, and
 * the citizens without a known shard come last. Each group keeps the order of
 * the list.
 */
export const groupFriendsByShard = <
  Friend extends { readonly activity: Pick<FriendActivity, "shard"> | null },
>(
  friends: readonly Friend[],
): ShardGroup<Friend>[] => {
  const friendsByShard = Map.groupBy(
    friends,
    ({ activity }) => activity?.shard ?? null,
  );

  return [...friendsByShard]
    .map(([shard, shardFriends]) => ({ shard, friends: shardFriends }))
    .toSorted((first, second) => {
      if (first.shard === null) return 1;
      if (second.shard === null) return -1;
      return (
        second.friends.length - first.friends.length ||
        first.shard.localeCompare(second.shard)
      );
    });
};
