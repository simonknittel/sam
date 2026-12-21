import {
  applyCurrentStateChange,
  CapabilityId,
  isCurrentStateStale,
  isOutsideOfUniverse,
  StateReadAccess,
  type CurrentState,
  type OwnerStateSnapshot,
  type StateCapabilityId,
  type StateDeliveryEventPayload,
} from "@sam-monorepo/domain";
import { replaceEqualDeep } from "@tanstack/react-query";

/** What a consumer knows about one state of one owner */
export interface OwnerCapabilityState {
  readonly access: StateReadAccess;
  /**
   * Null without access, or when the access is granted, but the owner has no
   * value
   */
  readonly state: CurrentState | null;
  /**
   * The last value of the relay: its next change applies only to this value.
   * `state` is a different value when a snapshot was newer. Null before the
   * first delivery, and when `state` is null.
   */
  readonly deliveredState: CurrentState | null;
  /**
   * The end of the live access on the clock of the browser (`Date.now()`).
   * Null without an end, and without access.
   */
  readonly accessEndsAt: number | null;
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
 * The value with the newest observation. The time of the arrival cannot tell
 * it: the live lane is faster than the history lane, thus a value of the
 * database can arrive at the relay after a newer value of the live lane. For
 * the same observation, the last arrival wins, for example a full state with
 * a different context.
 *
 * The parts of the value that did not change stay the same objects, thus
 * their components do not render again.
 */
const getNewerState = (
  previous: CurrentState | null,
  next: CurrentState | null,
) => {
  if (previous === null || next === null) return previous ?? next;

  const ageDifference =
    Date.parse(next.observed_at) - Date.parse(previous.observed_at) ||
    Date.parse(next.received_at) - Date.parse(previous.received_at);
  return ageDifference >= 0 ? replaceEqualDeep(previous, next) : previous;
};

const NOT_SHARED: OwnerCapabilityState = {
  access: StateReadAccess.NotShared,
  state: null,
  deliveredState: null,
  accessEndsAt: null,
};

export interface SnapshotRequest {
  /**
   * The keys of the store that a delivery of the relay or the end of an
   * access changed after the start of the request
   */
  readonly changedKeys: ReadonlySet<string>;
  /**
   * The clock of the browser at the answer minus the time of SAM in the
   * answer. It moves the ends of the access to the clock of the browser. The
   * answer comes after the read, thus the consumer removes a value a little
   * after the end of the access, never before it, and a wrong clock of the
   * browser does not keep a value longer.
   */
  readonly accessEndOffsetMilliseconds: number;
}

export interface CurrentStateSnapshotResult {
  readonly store: CurrentStateStore;
  /**
   * A value that the relay delivered during the request stays, but the
   * snapshot has no value: the consumer reads again when the database has the
   * value, or when the relay checked the access again
   */
  readonly hasUnconfirmedState: boolean;
}

/**
 * Applies a snapshot of the app. A snapshot with a value keeps a newer value
 * of the relay, because the database is some seconds behind the live lane.
 * The access that covers the older value also covers the newer one.
 *
 * A snapshot without a value removes the value, also when the access stays,
 * because the access possibly no longer covers the value (principle 5).
 * Examples: a revoked live grant next to a history grant, a remaining grant
 * with a later start, or a value outside of the live window. Only a change
 * during the request stays: a delivered value, and the end of an access,
 * because the read can be from before the end (the end requests a new
 * snapshot). Without access, the value of the owner leaves at once.
 */
export const applyCurrentStateSnapshot = (
  store: CurrentStateStore,
  snapshots: readonly OwnerStateSnapshot[],
  scope: CurrentStateScope,
  { changedKeys, accessEndOffsetMilliseconds }: SnapshotRequest,
): CurrentStateSnapshotResult => {
  const nextStore = new Map<string, OwnerCapabilityState>();
  let hasUnconfirmedState = false;

  for (const snapshot of snapshots) {
    if (!isInScope(scope, snapshot.ownerId, snapshot.capabilityId)) continue;

    const key = getCurrentStateKey(snapshot.ownerId, snapshot.capabilityId);

    switch (snapshot.access) {
      case StateReadAccess.NotShared:
        nextStore.set(key, NOT_SHARED);
        break;

      case StateReadAccess.Granted: {
        const isChanged = changedKeys.has(key);
        const previous =
          isChanged || snapshot.state !== null ? store.get(key) : undefined;
        // A delivery never removes the access, thus the access ended
        if (isChanged && previous?.access === StateReadAccess.NotShared) {
          nextStore.set(key, NOT_SHARED);
          break;
        }

        const state = getNewerState(previous?.state ?? null, snapshot.state);
        if (state !== null && snapshot.state === null)
          hasUnconfirmedState = true;

        nextStore.set(key, {
          access: StateReadAccess.Granted,
          state,
          deliveredState: previous?.deliveredState ?? null,
          accessEndsAt:
            snapshot.accessEndsAt === null
              ? null
              : snapshot.accessEndsAt.getTime() + accessEndOffsetMilliseconds,
        });
        break;
      }

      default:
        throw new Error(
          `Unknown state read access: ${snapshot.access satisfies never}`,
        );
    }
  }

  return { store: nextStore, hasUnconfirmedState };
};

/** True when a capability of an owner changed from no access to an access */
export const hasNewAccess = (
  previousStore: CurrentStateStore,
  store: CurrentStateStore,
) =>
  [...store].some(
    ([key, { access }]) =>
      access === StateReadAccess.Granted &&
      previousStore.get(key)?.access === StateReadAccess.NotShared,
  );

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

export interface DeliveredCurrentStatesResult {
  readonly store: CurrentStateStore;
  /**
   * A value of an owner and a capability without access in the store
   * arrived: the consumer reads a new snapshot
   */
  readonly isSnapshotNecessary: boolean;
}

/**
 * Applies a delivery of the relay: full states and changes. The relay checks
 * the access at each delivery. A value of an owner and a capability without
 * access in the store stays out: it can come from a new grant, but also from
 * a delivery that the relay checked before the end of the access (principle
 * 5). Only a new snapshot tells.
 *
 * A change that does not apply to the last value of the relay (for example
 * after a lost event) changes nothing: the next full state corrects the
 * value.
 */
export const applyDeliveredCurrentStates = (
  store: CurrentStateStore,
  { states, changes }: StateDeliveryEventPayload,
  scope: CurrentStateScope,
): DeliveredCurrentStatesResult => {
  /** Each gives the new value of the relay, or null when it does not apply */
  const updates = [
    ...states.map((state) => ({
      ownerId: state.owner_id,
      capabilityId: state.capability_id,
      // Also a state with an older observation, for example after a restart of the relay: its next change applies to this state
      apply: (base: CurrentState | null) => replaceEqualDeep(base, state),
    })),
    ...changes.map((change) => ({
      ownerId: change.owner_id,
      capabilityId: change.capability_id,
      apply: (base: CurrentState | null) =>
        base && applyCurrentStateChange(base, change),
    })),
  ];

  let nextStore: Map<string, OwnerCapabilityState> | null = null;
  let isSnapshotNecessary = false;

  for (const { ownerId, capabilityId, apply } of updates) {
    if (!isInScope(scope, ownerId, capabilityId)) continue;

    const key = getCurrentStateKey(ownerId, capabilityId);
    const previous = (nextStore ?? store).get(key);
    if (previous?.access === StateReadAccess.NotShared) {
      isSnapshotNecessary = true;
      continue;
    }

    const base = previous?.deliveredState ?? null;
    const deliveredState = apply(base);
    if (deliveredState === null || deliveredState === base) continue;

    nextStore ??= new Map(store);
    nextStore.set(key, {
      access: StateReadAccess.Granted,
      state: getNewerState(previous?.state ?? null, deliveredState),
      deliveredState,
      accessEndsAt: previous?.accessEndsAt ?? null,
    });
  }

  return { store: nextStore ?? store, isSnapshotNecessary };
};

/** The earliest end of the access in the store, or null */
export const getNextAccessEnd = (store: CurrentStateStore) => {
  let nextAccessEnd: number | null = null;
  for (const { accessEndsAt } of store.values())
    if (
      accessEndsAt !== null &&
      (nextAccessEnd === null || accessEndsAt < nextAccessEnd)
    )
      nextAccessEnd = accessEndsAt;

  return nextAccessEnd;
};

/**
 * Removes the values whose access ended at the time `now` (`Date.now()`):
 * they have no access until the next snapshot (principle 5). Gives the same
 * store when no access ended.
 */
export const removeEndedAccess = (
  store: CurrentStateStore,
  now: number,
): CurrentStateStore => {
  const isEnded = ({ accessEndsAt }: OwnerCapabilityState) =>
    accessEndsAt !== null && accessEndsAt <= now;
  if (!Array.from(store.values()).some(isEnded)) return store;

  return new Map(
    Array.from(store, ([key, entry]) => [
      key,
      isEnded(entry) ? NOT_SHARED : entry,
    ]),
  );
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

/** A view with a value */
export type CurrentStateViewWithValue<Id extends StateCapabilityId> = Extract<
  CurrentStateView<Id>,
  { readonly receivedAt: Date }
>;

export const hasValue = <Id extends StateCapabilityId>(
  view: CurrentStateView<Id>,
): view is CurrentStateViewWithValue<Id> => view.state !== null;

/** The view with the newest arrival. Null when no view has a value. */
export const getNewestView = <Id extends StateCapabilityId>(
  views: readonly CurrentStateView<Id>[],
) =>
  views
    .filter(hasValue)
    .reduce<CurrentStateViewWithValue<Id> | null>(
      (newest, view) =>
        newest === null || view.receivedAt > newest.receivedAt ? view : newest,
      null,
    );

/**
 * The states of the presence of one citizen (`PRESENCE_CAPABILITY_IDS`), as
 * the consumer client gives them
 */
export interface PresenceStateViews {
  readonly playerStatus: CurrentStateView<CapabilityId.PlayerStatus>;
  readonly location: CurrentStateView<CapabilityId.Location>;
  readonly gameSession: CurrentStateView<CapabilityId.GameSession>;
}

/** A raw value of a current `game_session` (see `GameSessionState`). Else null. */
export const getCurrentSessionState = (
  gameSession: CurrentStateView<CapabilityId.GameSession>,
) =>
  gameSession.status === CurrentStateStatus.Current
    ? gameSession.state.value.state
    : null;

/** The states whose values are wrong outside of the universe */
const UNIVERSE_CAPABILITY_IDS: ReadonlySet<StateCapabilityId> = new Set([
  CapabilityId.PlayerStatus,
  CapabilityId.Location,
]);

const NO_VALUE_VIEW = {
  status: CurrentStateStatus.NoValue,
  state: null,
} as const;

/**
 * In the main menu and in a loading screen (`isOutsideOfUniverse()`), the
 * last values of the player and of the location are not stale yet, but no
 * longer correct: they have no value then. `sessionState`: see
 * `getCurrentSessionState()`.
 */
export const hideOutsideOfUniverse = <Id extends StateCapabilityId>(
  capabilityId: Id,
  view: CurrentStateView<Id>,
  sessionState: number | null,
): CurrentStateView<Id> =>
  isOutsideOfUniverse(sessionState) && UNIVERSE_CAPABILITY_IDS.has(capabilityId)
    ? NO_VALUE_VIEW
    : view;
