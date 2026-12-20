import { EmptyState } from "@/modules/common/components/EmptyState";
import Note from "@/modules/common/components/Note";
import type {
  TrpcClient,
  WatchCurrentStatesProcedure,
} from "@/modules/remote-control-program/consumer/CurrentStatesConsumer";
import { useCurrentStates } from "@/modules/remote-control-program/consumer/useCurrentStates";
import type { RouterOutputs } from "@/trpc/react";
import { CapabilityId, type StateCapabilityId } from "@sam-monorepo/domain";
import { useMemo } from "react";
import { PROBLEM_TEXTS } from "../utils/friendListTexts";
import { getFriendStatus, isFriendStatusLoading } from "../utils/friendStatus";
import { ActiveFriends } from "./ActiveFriends";
import { FriendItems } from "./FriendItems";
import { FriendSection } from "./FriendSection";
import { InactiveFriend } from "./InactiveFriend";

/** The procedure accepts only these */
const FRIEND_LIST_CAPABILITY_IDS: readonly StateCapabilityId[] = [
  CapabilityId.PlayerStatus,
  CapabilityId.Location,
  CapabilityId.GameSession,
];

const createFriendListProcedure =
  (client: TrpcClient): WatchCurrentStatesProcedure =>
  (input, options) =>
    client.friendList.watchCurrentStates.mutate(input, options);

interface Props {
  readonly friendList: RouterOutputs["friendList"]["listFriends"];
}

/**
 * The active citizens with their live data, then the others. The viewer is
 * the first one of their section or shard.
 */
export const Friends = ({ friendList }: Props) => {
  const { viewer, friends, hasMoreFriends } = friendList;
  const listedCitizens = useMemo(() => [viewer, ...friends], [viewer, friends]);
  const citizenIds = useMemo(
    () => listedCitizens.map(({ citizen }) => citizen.id),
    [listedCitizens],
  );
  const { getState, now, problem } = useCurrentStates(
    citizenIds,
    FRIEND_LIST_CAPABILITY_IDS,
    createFriendListProcedure,
  );

  const citizensWithStatus = listedCitizens.map(({ citizen, isActive }) => {
    const views = {
      playerStatus: getState(citizen.id, CapabilityId.PlayerStatus),
      location: getState(citizen.id, CapabilityId.Location),
      gameSession: getState(citizen.id, CapabilityId.GameSession),
    };
    const status = getFriendStatus(views);

    return {
      citizen,
      views,
      ...status,
      // Until the first snapshot, the list keeps its sections
      isActive: isFriendStatusLoading(views)
        ? isActive
        : status.activity !== null,
    };
  });
  const activeCitizens = citizensWithStatus.filter(({ isActive }) => isActive);
  const inactiveCitizens = citizensWithStatus.filter(
    ({ isActive }) => !isActive,
  );
  const problemText = problem === null ? null : PROBLEM_TEXTS[problem];

  return (
    <div className="flex flex-col gap-4">
      {problemText && <Note type="error" message={problemText} />}

      {activeCitizens.length > 0 && (
        <FriendSection title="Online" count={activeCitizens.length}>
          <ActiveFriends friends={activeCitizens} now={now} />
        </FriendSection>
      )}

      {inactiveCitizens.length > 0 && (
        <FriendSection title="Offline" count={inactiveCitizens.length}>
          <FriendItems>
            {inactiveCitizens.map(({ citizen, lastSeenAt }) => (
              <InactiveFriend
                key={citizen.id}
                citizen={citizen}
                lastSeenAt={lastSeenAt}
                now={now}
              />
            ))}
          </FriendItems>
        </FriendSection>
      )}

      {friends.length === 0 && (
        <EmptyState className="text-sm">
          Aktuell teilt niemand Live-Daten mit dir.
        </EmptyState>
      )}

      {hasMoreFriends && (
        <p className="text-sm text-neutral-500">
          Weitere Citizens werden nicht angezeigt.
        </p>
      )}
    </div>
  );
};
