"use client";

import { QueryErrorNote } from "@/modules/remote-control-program/components/QueryErrorNote";
import type { FriendListQuery } from "../hooks/useFriendListQuery";
import { FriendListLoading } from "./FriendListLoading";
import { Friends } from "./Friends";

interface Props {
  readonly query: FriendListQuery;
}

/**
 * The popover of the friend list (see "Friend list" of
 * `docs/architecture/remote-control-program/README.md`). It watches the states only
 * while it is open.
 */
export const FriendListContent = ({ query }: Props) => {
  if (query.isPending) return <FriendListLoading />;

  if (query.isError)
    return (
      <QueryErrorNote
        error={query.error}
        fallbackText="Die Freundesliste konnte nicht geladen werden."
        onRetry={() => void query.refetch()}
      />
    );

  return <Friends friendList={query.data} />;
};
