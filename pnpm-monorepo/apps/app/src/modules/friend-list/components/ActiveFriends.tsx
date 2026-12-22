import type { PresenceStateViews } from "@/modules/remote-control-program/consumer/currentStates";
import type { CitizenReference } from "@sam-monorepo/application";
import type { FriendActivity } from "../utils/friendActivity";
import { groupFriendsByShard } from "../utils/groupFriendsByShard";
import { ActiveFriend } from "./ActiveFriend";
import { FriendItems } from "./FriendItems";
import { FriendShardGroup } from "./FriendShardGroup";

interface Friend {
  readonly citizen: CitizenReference;
  /** Null until the first snapshot of the states */
  readonly activity: FriendActivity | null;
  readonly views: PresenceStateViews;
}

interface Props {
  readonly friends: readonly Friend[];
  readonly now: Date;
}

/** Grouped by the shard, when the viewer can read the shard of a citizen */
export const ActiveFriends = ({ friends, now }: Props) => {
  const groups = groupFriendsByShard(friends);
  if (groups.every(({ shard }) => shard === null))
    return <ActiveFriendItems friends={friends} now={now} />;

  return groups.map(({ shard, friends: shardFriends }) => (
    <FriendShardGroup
      key={shard ?? "without_shard"}
      shard={shard}
      count={shardFriends.length}
    >
      <ActiveFriendItems friends={shardFriends} now={now} />
    </FriendShardGroup>
  ));
};

const ActiveFriendItems = ({ friends, now }: Props) => (
  <FriendItems>
    {friends.map(({ citizen, activity, views }) => (
      <ActiveFriend
        key={citizen.id}
        citizen={citizen}
        activity={activity}
        views={views}
        now={now}
      />
    ))}
  </FriendItems>
);
