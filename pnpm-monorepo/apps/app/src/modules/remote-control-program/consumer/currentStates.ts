import {
  CAPABILITY_CATALOG,
  StateReadAccess,
  type CurrentState,
  type OwnerStateSnapshot,
  type StateCapabilityId,
} from "@sam-monorepo/domain";

/** What a consumer knows about one state of one owner */
export interface OwnerCapabilityState {
  readonly access: StateReadAccess;
  /**
   * Null without access, or when the access is granted, but the owner has no
   * value
   */
  readonly state: CurrentState | null;
}

/** The states of the owners, by `getCurrentStateKey()` */
export type CurrentStateStore = ReadonlyMap<string, OwnerCapabilityState>;

export const EMPTY_CURRENT_STATE_STORE: CurrentStateStore = new Map();

export const getCurrentStateKey = (
  ownerId: string,
  capabilityId: StateCapabilityId,
) => `${ownerId}|${capabilityId}`;

/** The owners and the capabilities that a consumer watches */
export interface CurrentStateScope {
  readonly ownerCitizenIds: readonly string[];
  readonly capabilityIds: readonly StateCapabilityId[];
}

const isInScope = (
  scope: CurrentStateScope,
  ownerId: string,
  capabilityId: StateCapabilityId,
) =>
  scope.ownerCitizenIds.includes(ownerId) &&
  scope.capabilityIds.includes(capabilityId);

/**
 * The time of the arrival at the relay. The stale time uses the time of the
 * relay (see "Time" of `docs/remote-control-program/README.md`), thus a
 * wrong clock on the machine of the owner does not make a value stale.
 */
const getArrivalTime = (state: CurrentState) =>
  new Date(state.received_at).getTime();

/** Inside the same connector, the newest value applies */
const getNewerState = (
  first: CurrentState | null,
  second: CurrentState | null,
) => {
  if (first === null) return second;
  if (second === null) return first;

  return getArrivalTime(second) >= getArrivalTime(first) ? second : first;
};

/**
 * Applies a snapshot of the app. A delivery of the relay can arrive while
 * the snapshot is read, thus a newer delivered value stays. Without access,
 * the value of the owner leaves at once (principle 5).
 */
export const applyCurrentStateSnapshot = (
  store: CurrentStateStore,
  snapshots: readonly OwnerStateSnapshot[],
  scope: CurrentStateScope,
): CurrentStateStore => {
  const nextStore = new Map<string, OwnerCapabilityState>();

  for (const snapshot of snapshots) {
    if (!isInScope(scope, snapshot.ownerId, snapshot.capabilityId)) continue;

    const key = getCurrentStateKey(snapshot.ownerId, snapshot.capabilityId);

    switch (snapshot.access) {
      case StateReadAccess.NotShared:
        nextStore.set(key, { access: StateReadAccess.NotShared, state: null });
        break;

      case StateReadAccess.Granted: {
        const previous = store.get(key);
        const previousState =
          previous?.access === StateReadAccess.Granted ? previous.state : null;

        nextStore.set(key, {
          access: StateReadAccess.Granted,
          state: getNewerState(previousState, snapshot.state),
        });
        break;
      }

      default:
        throw new Error(
          `Unknown state read access: ${snapshot.access satisfies never}`,
        );
    }
  }

  return nextStore;
};

/** Keeps the values of the owners and the capabilities of the scope */
export const retainCurrentStatesInScope = (
  store: CurrentStateStore,
  scope: CurrentStateScope,
): CurrentStateStore => {
  const scopeKeys = new Set(
    scope.ownerCitizenIds.flatMap((ownerId) =>
      scope.capabilityIds.map((capabilityId) =>
        getCurrentStateKey(ownerId, capabilityId),
      ),
    ),
  );

  return new Map([...store].filter(([key]) => scopeKeys.has(key)));
};

/**
 * Applies the states of a delivery of the relay. The relay checks the access
 * at each delivery, thus a delivered value has access.
 */
export const applyDeliveredCurrentStates = (
  store: CurrentStateStore,
  states: readonly CurrentState[],
  scope: CurrentStateScope,
): CurrentStateStore => {
  let nextStore: Map<string, OwnerCapabilityState> | null = null;

  for (const state of states) {
    if (!isInScope(scope, state.owner_id, state.capability_id)) continue;

    const key = getCurrentStateKey(state.owner_id, state.capability_id);
    const previous = (nextStore ?? store).get(key);
    const previousState =
      previous?.access === StateReadAccess.Granted ? previous.state : null;
    const newerState = getNewerState(previousState, state);
    if (
      previous?.access === StateReadAccess.Granted &&
      newerState === previous.state
    )
      continue;

    nextStore ??= new Map(store);
    nextStore.set(key, { access: StateReadAccess.Granted, state: newerState });
  }

  return nextStore ?? store;
};

/**
 * The time of SAM minus the clock of the browser. SAM reads its time between
 * the request and the answer, thus the middle of the two times is the
 * estimate. Its error is at most half of the round trip.
 */
export const getServerClockOffsetMilliseconds = (
  serverTime: Date,
  requestedAtMilliseconds: number,
  answeredAtMilliseconds: number,
) =>
  serverTime.getTime() - (requestedAtMilliseconds + answeredAtMilliseconds) / 2;

/** The age of the value at `now` (the time of SAM), never below 0 */
export const getCurrentStateAgeMilliseconds = (
  state: CurrentState,
  now: Date,
) => Math.max(0, now.getTime() - getArrivalTime(state));

/** A stale value is older than the stale time of its capability */
export const isCurrentStateStale = (state: CurrentState, now: Date) =>
  getCurrentStateAgeMilliseconds(state, now) >
  CAPABILITY_CATALOG[state.capability_id].staleAfterMilliseconds;

/** What a control UI shows for one state of one owner */
export enum CurrentStateStatus {
  /** The first snapshot with the owner is missing */
  Loading = "loading",
  /**
   * The consumer has no value and cannot read one now, for example without
   * a network or without access to the Remote Control Program
   */
  Unavailable = "unavailable",
  /** No valid grant. The viewer does not learn whether a value exists. */
  NotShared = "not_shared",
  /** The viewer has access, but the owner has no value */
  NoValue = "no_value",
  Stale = "stale",
  Current = "current",
}

export type StateOfCapability<Id extends StateCapabilityId> = Extract<
  CurrentState,
  { capability_id: Id }
>;

export type CurrentStateView<Id extends StateCapabilityId> =
  | {
      readonly status:
        | CurrentStateStatus.Loading
        | CurrentStateStatus.Unavailable
        | CurrentStateStatus.NotShared
        | CurrentStateStatus.NoValue;
      readonly state: null;
    }
  | {
      readonly status: CurrentStateStatus.Stale | CurrentStateStatus.Current;
      readonly state: StateOfCapability<Id>;
      /** The time of the arrival at the relay */
      readonly receivedAt: Date;
    };

const hasCapability = <Id extends StateCapabilityId>(
  state: CurrentState,
  capabilityId: Id,
): state is StateOfCapability<Id> => state.capability_id === capabilityId;

/**
 * The status of one state of one owner at the time `now`. `hasProblem`:
 * the consumer cannot read the states now.
 */
export const getCurrentStateView = <Id extends StateCapabilityId>(
  store: CurrentStateStore,
  ownerId: string,
  capabilityId: Id,
  { now, hasProblem }: { readonly now: Date; readonly hasProblem: boolean },
): CurrentStateView<Id> => {
  const entry = store.get(getCurrentStateKey(ownerId, capabilityId));
  if (entry === undefined)
    return {
      status: hasProblem
        ? CurrentStateStatus.Unavailable
        : CurrentStateStatus.Loading,
      state: null,
    };

  if (entry.access === StateReadAccess.NotShared)
    return { status: CurrentStateStatus.NotShared, state: null };

  if (entry.state === null || !hasCapability(entry.state, capabilityId))
    return { status: CurrentStateStatus.NoValue, state: null };

  return {
    status: isCurrentStateStale(entry.state, now)
      ? CurrentStateStatus.Stale
      : CurrentStateStatus.Current,
    state: entry.state,
    receivedAt: new Date(entry.state.received_at),
  };
};
