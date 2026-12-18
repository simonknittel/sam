"use client";

import { QueryErrorNote } from "@/modules/auec-wallet/components/QueryErrorNote";
import { EmptyState } from "@/modules/common/components/EmptyState";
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

  if (query.data.friends.length === 0)
    return (
      <EmptyState className="text-sm">
        Aktuell teilt niemand seine Live-Daten mit dir.
      </EmptyState>
    );

  return <Friends friendList={query.data} />;
};
