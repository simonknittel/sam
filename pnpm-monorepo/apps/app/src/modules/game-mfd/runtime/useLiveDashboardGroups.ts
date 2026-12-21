import type {
  TrpcClient,
  WatchCurrentStatesProcedure,
} from "@/modules/remote-control-program/consumer/CurrentStatesConsumer";
import { useCurrentStates } from "@/modules/remote-control-program/consumer/useCurrentStates";
import { useGameActionRequests } from "@/modules/remote-control-program/hooks/useGameActionRequests";
import { api } from "@/trpc/react";
import {
  listDashboardGroupCapabilityIds,
  listDashboardGroupWidgets,
  type DashboardPage,
  type GameActionName,
} from "@sam-monorepo/domain";
import { useMemo } from "react";
import { GAME_ACTION_PRESENTATIONS } from "../utils/gameActionPresentations";
import { createCitizenRuntime } from "./citizenRuntime";
import type {
  DashboardGroupEntry,
  DashboardGroups,
} from "./DashboardGroupsContext";
import type { DashboardRuntime } from "./DashboardRuntimeContext";
import {
  GroupEntryKind,
  GroupListStatus,
  listGroupEntries,
  type GroupCitizen,
  type GroupEntrySource,
  type GroupList,
} from "./groupEntries";

/**
 * Like the friend list: a citizen who starts to play or changes the shard
 * comes into the list with the next read
 */
const CANDIDATES_REFRESH_INTERVAL_MILLISECONDS = 30_000;

const createGroupProcedure =
  (client: TrpcClient): WatchCurrentStatesProcedure =>
  (input, options) =>
    client.gameMfd.watchGroupStates.mutate(input, options);

/** The handle of a citizen, for the messages */
export const getGroupCitizenName = ({ handle }: GroupCitizen) =>
  handle ?? "Unbekannt";

interface Options {
  readonly viewer: GroupCitizen;
  /**
   * Only the group widgets of the open page watch other citizens. Undefined
   * for a document without pages.
   */
  readonly page: DashboardPage | undefined;
  /** The selected citizens of the dashboard, without the deleted citizens */
  readonly selectedCitizens: readonly GroupCitizen[];
  readonly ownRuntime: DashboardRuntime;
  /** True for a moment after the keys moved */
  readonly isPressBlocked: () => boolean;
}

export interface LiveDashboardGroups extends DashboardGroups {
  /**
   * The citizens of each group widget in the order of their places. A change
   * moves the keys.
   */
  readonly arrangement: string;
}

/**
 * The live data of the citizens of the group widgets of the open page. The
 * candidates come from the stored states, thus a citizen who is not shown
 * starts no live lane. The shown citizens get the fast interval of the Game
 * MFD, with the states of the cells and `game_session`. Use it once for each
 * dashboard (see `useCurrentStates()`).
 */
export const useLiveDashboardGroups = ({
  viewer,
  page,
  selectedCitizens,
  ownRuntime,
  isPressBlocked,
}: Options): LiveDashboardGroups => {
  const widgets = useMemo(
    () => (page ? listDashboardGroupWidgets(page) : []),
    [page],
  );
  const capabilityIds = useMemo(
    () => listDashboardGroupCapabilityIds(widgets),
    [widgets],
  );

  const candidatesQuery = api.gameMfd.listGroupCandidates.useQuery(undefined, {
    enabled: widgets.length > 0,
    refetchInterval: CANDIDATES_REFRESH_INTERVAL_MILLISECONDS,
  });
  // After a failed read, the last candidates stay
  const candidates = candidatesQuery.data ?? null;

  const lists = new Map<string, GroupList>(
    widgets.map((widget) => [
      widget.id,
      candidates === null && candidatesQuery.isError
        ? { status: GroupListStatus.Unavailable, entries: [] }
        : listGroupEntries({
            settings: widget,
            candidates,
            viewer,
            selectedCitizens,
          }),
    ]),
  );

  const shownCitizenIds = [
    ...new Set(
      [...lists.values()].flatMap(({ entries }) =>
        entries.flatMap(({ kind, citizen }) =>
          kind === GroupEntryKind.Candidate ? [citizen.id] : [],
        ),
      ),
    ),
  ].toSorted();

  const { getState, now } = useCurrentStates(
    shownCitizenIds,
    capabilityIds,
    createGroupProcedure,
  );
  const { getPendingActionNames, requestAction } = useGameActionRequests({
    getActionLabel: ({ ownerCitizenId, actionName }) => {
      const citizen = candidates?.candidates.find(
        (candidate) => candidate.citizen.id === ownerCitizenId,
      )?.citizen;
      const label = GAME_ACTION_PRESENTATIONS[actionName].label;
      return citizen ? `${label} für ${getGroupCitizenName(citizen)}` : label;
    },
  });

  const createCandidateRuntime = (
    citizen: GroupCitizen,
    actionNames: readonly GameActionName[],
  ) => {
    const requestableActionNames = new Set(actionNames);

    return createCitizenRuntime({
      citizenName: getGroupCitizenName(citizen),
      capabilityIds,
      getState: (capabilityId) => getState(citizen.id, capabilityId),
      now,
      pendingActionNames: getPendingActionNames(citizen.id),
      canRequestAction: (actionName) => requestableActionNames.has(actionName),
      requestAction: (actionName, holdMilliseconds, options) =>
        requestAction(
          { ownerCitizenId: citizen.id, actionName, holdMilliseconds },
          options,
        ),
      isPressBlocked,
    }).runtime;
  };

  const toEntry = (source: GroupEntrySource): DashboardGroupEntry => {
    const { kind, citizen } = source;
    switch (kind) {
      case GroupEntryKind.Viewer:
        return { kind, citizen, runtime: ownRuntime };
      case GroupEntryKind.Candidate:
        return {
          kind,
          citizen,
          runtime: createCandidateRuntime(citizen, source.actionNames),
        };
      case GroupEntryKind.NoAccess:
        return { kind, citizen, runtime: null };
      default:
        throw new Error(`Unknown group entry: ${kind satisfies never}`);
    }
  };

  return {
    arrangement: [...lists.values()]
      .map(
        ({ status, entries }) =>
          `${status}:${entries.map(({ citizen }) => citizen.id).join(",")}`,
      )
      .join(" "),
    isPressBlocked,
    getEntries: (widget) => {
      const list = lists.get(widget.id) ?? {
        status: GroupListStatus.Loading,
        entries: [],
      };
      return { status: list.status, entries: list.entries.map(toEntry) };
    },
  };
};
