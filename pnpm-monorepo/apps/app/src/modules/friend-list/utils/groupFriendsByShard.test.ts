import { expect, test } from "vitest";
import { groupFriendsByShard } from "./groupFriendsByShard";

const createFriend = (handle: string, shard: string | null) => ({
  handle,
  activity: { shard },
});

test("the largest shard comes first, and the citizens without a shard come last", () => {
  const friends = [
    createFriend("alpha", null),
    createFriend("bravo", "pub_use1b_1_010"),
    createFriend("charlie", "pub_euw1b_1_100"),
    createFriend("delta", "pub_euw1b_1_100"),
    createFriend("echo", "pub_apse2b_1_020"),
    // Before the first snapshot
    { handle: "foxtrot", activity: null },
  ];

  expect(
    groupFriendsByShard(friends).map(({ shard, friends: shardFriends }) => [
      shard,
      shardFriends.map(({ handle }) => handle),
    ]),
  ).toEqual([
    ["pub_euw1b_1_100", ["charlie", "delta"]],
    ["pub_apse2b_1_020", ["echo"]],
    ["pub_use1b_1_010", ["bravo"]],
    [null, ["alpha", "foxtrot"]],
  ]);
});
