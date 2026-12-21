import {
  DashboardGroupSource,
  MAXIMUM_DASHBOARD_GROUP_ENTRIES,
  type DashboardGroupWidget,
  type GameActionName,
} from "@sam-monorepo/domain";

export interface GroupCitizen {
  readonly id: string;
  /** Null: the citizen has no handle */
  readonly handle: string | null;
}

/** A citizen who shares the live data with the viewer */
export interface GroupCandidate {
  readonly citizen: GroupCitizen;
  /** The actions that the grants for actions of the citizen name */
  readonly actionNames: readonly GameActionName[];
  readonly isOnline: boolean;
  readonly isOnSameShard: boolean;
}

/** The answer of `gameMfd.listGroupCandidates` */
export interface GroupCandidates {
  readonly candidates: readonly GroupCandidate[];
  readonly hasViewerShard: boolean;
}

export enum GroupListStatus {
  Loading = "loading",
  /** The candidates cannot be read */
  Unavailable = "unavailable",
  /** The source "same shard" without a known shard of the viewer */
  NoShard = "no_shard",
  Ready = "ready",
}

export enum GroupEntryKind {
  /** The own data, with all actions */
  Viewer = "viewer",
  /** A citizen who shares the live data with the viewer */
  Candidate = "candidate",
  /** A selected citizen who does not share the live data with the viewer */
  NoAccess = "no_access",
}

export type GroupEntrySource =
  | {
      readonly kind: GroupEntryKind.Viewer | GroupEntryKind.NoAccess;
      readonly citizen: GroupCitizen;
    }
  | {
      readonly kind: GroupEntryKind.Candidate;
      readonly citizen: GroupCitizen;
      readonly actionNames: readonly GameActionName[];
    };

export interface GroupList {
  readonly status: GroupListStatus;
  /** Empty unless the status is `Ready` */
  readonly entries: readonly GroupEntrySource[];
}

interface Input {
  readonly settings: Pick<
    DashboardGroupWidget,
    "source" | "citizen_ids" | "includes_viewer"
  >;
  /** Null while the candidates load */
  readonly candidates: GroupCandidates | null;
  readonly viewer: GroupCitizen;
  /** The selected citizens of the dashboard, without the deleted citizens */
  readonly selectedCitizens: readonly GroupCitizen[];
}

const NAME_COLLATOR = new Intl.Collator("en", {
  sensitivity: "base",
  numeric: true,
});

/** By the handle, the citizens without a handle last */
const compareCandidates = (first: GroupCandidate, second: GroupCandidate) => {
  const firstHandle = first.citizen.handle;
  const secondHandle = second.citizen.handle;
  if (firstHandle === null) return secondHandle === null ? 0 : 1;
  if (secondHandle === null) return -1;
  return NAME_COLLATOR.compare(firstHandle, secondHandle);
};

const toCandidateEntries = (
  candidates: readonly GroupCandidate[],
): GroupEntrySource[] =>
  candidates.toSorted(compareCandidates).map(({ citizen, actionNames }) => ({
    kind: GroupEntryKind.Candidate,
    citizen,
    actionNames,
  }));

const listSourceEntries = (
  { source, citizen_ids }: Input["settings"],
  { candidates }: GroupCandidates,
  viewer: GroupCitizen,
  selectedCitizens: readonly GroupCitizen[],
): GroupEntrySource[] => {
  switch (source) {
    case DashboardGroupSource.Everyone:
      return toCandidateEntries(candidates);
    case DashboardGroupSource.Online:
      return toCandidateEntries(candidates.filter(({ isOnline }) => isOnline));
    case DashboardGroupSource.SameShard:
      return toCandidateEntries(
        candidates.filter(({ isOnSameShard }) => isOnSameShard),
      );
    case DashboardGroupSource.Selection: {
      const candidatesById = new Map(
        candidates.map((candidate) => [candidate.citizen.id, candidate]),
      );
      const citizensById = new Map(
        selectedCitizens.map((citizen) => [citizen.id, citizen]),
      );

      return citizen_ids.flatMap((citizenId): GroupEntrySource[] => {
        // A shared dashboard can select its viewer
        if (citizenId === viewer.id)
          return [{ kind: GroupEntryKind.Viewer, citizen: viewer }];

        const candidate = candidatesById.get(citizenId);
        if (candidate) return toCandidateEntries([candidate]);

        const citizen = citizensById.get(citizenId);
        return citizen ? [{ kind: GroupEntryKind.NoAccess, citizen }] : [];
      });
    }
    default:
      throw new Error(`Unknown group source: ${source satisfies never}`);
  }
};

/**
 * The citizens of a group widget, in their order: the viewer first, then the
 * citizens of the source by their name, or the selection in its order. A
 * maximum of `MAXIMUM_DASHBOARD_GROUP_ENTRIES`.
 */
export const listGroupEntries = ({
  settings,
  candidates,
  viewer,
  selectedCitizens,
}: Input): GroupList => {
  if (candidates === null)
    return { status: GroupListStatus.Loading, entries: [] };
  if (
    settings.source === DashboardGroupSource.SameShard &&
    !candidates.hasViewerShard
  )
    return { status: GroupListStatus.NoShard, entries: [] };

  const sourceEntries = listSourceEntries(
    settings,
    candidates,
    viewer,
    selectedCitizens,
  );
  const entries = settings.includes_viewer
    ? [
        { kind: GroupEntryKind.Viewer, citizen: viewer } as const,
        ...sourceEntries.filter(({ citizen }) => citizen.id !== viewer.id),
      ]
    : sourceEntries;

  return {
    status: GroupListStatus.Ready,
    entries: entries.slice(0, MAXIMUM_DASHBOARD_GROUP_ENTRIES),
  };
};
