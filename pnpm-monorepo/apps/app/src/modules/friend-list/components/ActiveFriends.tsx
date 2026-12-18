import type { CitizenReference } from "@sam-monorepo/application";
import type { FriendActivity } from "../utils/friendStatus";
import { groupFriendsByShard } from "../utils/groupFriendsByShard";
import { ActiveFriend } from "./ActiveFriend";
import { FriendItems } from "./FriendItems";
import { FriendShardGroup } from "./FriendShardGroup";

interface Friend {
  readonly citizen: CitizenReference;
  /** Null until the first snapshot of the states */
  readonly activity: FriendActivity | null;
}

interface Props {
  readonly friends: readonly Friend[];
}

/** Grouped by the shard, when the viewer can read the shard of a citizen */
export const ActiveFriends = ({ friends }: Props) => {
  const groups = groupFriendsByShard(friends);
  if (groups.every(({ shard }) => shard === null))
    return <ActiveFriendItems friends={friends} />;

  return groups.map(({ shard, friends: shardFriends }) => (
    <FriendShardGroup
      key={shard ?? "without_shard"}
      shard={shard}
      count={shardFriends.length}
    >
      <ActiveFriendItems friends={shardFriends} />
    </FriendShardGroup>
  ));
};

const ActiveFriendItems = ({ friends }: Props) => (
  <FriendItems>
    {friends.map(({ citizen, activity }) => (
      <ActiveFriend key={citizen.id} citizen={citizen} activity={activity} />
    ))}
  </FriendItems>
);
