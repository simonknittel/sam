import type { api } from "@/trpc/react";
import {
  stateDeliveryEventPayloadSchema,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { TRPCClientError } from "@trpc/client";
import {
  applyCurrentStateSnapshot,
  applyDeliveredCurrentStates,
  EMPTY_CURRENT_STATE_STORE,
  getServerClockOffsetMilliseconds,
  retainCurrentStatesInScope,
  type CurrentStateScope,
  type CurrentStateStore,
} from "./currentStates";
import type { RealtimeChannelHandlers } from "./realtimeChannel";

type TrpcClient = ReturnType<typeof api.useUtils>["client"];

/**
 * The renewal interval before the first answer of the app. The answer of
 * `renewWatchLease()` gives the interval of the application package.
 */
const DEFAULT_RENEWAL_INTERVAL_MILLISECONDS = 60_000;

/**
 * The interval of the snapshots while the realtime delivery works. The relay
 * sends nothing after the end of a grant, thus the snapshot removes the
 * values of the owner within this time (principle 5).
 */
const SNAPSHOT_INTERVAL_MILLISECONDS = 15_000;

/**
 * The interval of the snapshots without the realtime delivery, for example
 * without a relay service or without a connection to the realtime service.
 * It is far below the stale time, thus a value of a runtime that sends does
 * not become stale.
 */
const SNAPSHOT_INTERVAL_WITHOUT_REALTIME_MILLISECONDS = 5_000;

/** The renewal and the snapshot need some small queries */
const REQUEST_TIMEOUT_MILLISECONDS = 10_000;

export enum CurrentStatesProblem {
  /**
   * A request failed, for example without a network. The consumer tries
   * again at the next snapshot.
   */
  RequestFailed = "request_failed",
  /**
   * The viewer has the maximum number of open consumers of a capability
   * (see `MAXIMUM_WATCH_LEASES_PER_VIEWER`), for example many open tabs. The
   * relay sends no new values to this consumer: it reads them with the
   * snapshots.
   */
  TooManyConsumers = "too_many_consumers",
  /**
   * The viewer cannot read the states: no citizen, no
   * `remoteControlProgram;use`, the program is off, or an admin assumes the
   * user
   */
  Forbidden = "forbidden",
  /** The session of the browser ended: the user must log in again */
  SessionExpired = "session_expired",
}

/** The state shows the most severe problem */
const PROBLEM_SEVERITY: Record<CurrentStatesProblem, number> = {
  [CurrentStatesProblem.RequestFailed]: 0,
  [CurrentStatesProblem.TooManyConsumers]: 1,
  [CurrentStatesProblem.Forbidden]: 2,
  [CurrentStatesProblem.SessionExpired]: 3,
};

/** The viewer cannot read the states of the owners */
const isAccessProblem = (problem: CurrentStatesProblem | null | undefined) =>
  problem === CurrentStatesProblem.Forbidden ||
  problem === CurrentStatesProblem.SessionExpired;

enum ProblemSource {
  Lease = "lease",
  Snapshot = "snapshot",
}

export interface CurrentStatesConsumerState {
  readonly scope: CurrentStateScope;
  readonly store: CurrentStateStore;
  readonly problem: CurrentStatesProblem | null;
  /**
   * The time of SAM minus the clock of the browser, from the last snapshot.
   * 0 before the first snapshot.
   */
  readonly serverClockOffsetMilliseconds: number;
}

/** The data of one mount of the consumer. A new mount starts a new session. */
interface Session {
  /** A random id for the watch leases, kept while the consumer is mounted */
  readonly consumerId: string;
  /** Aborts the requests of the session when the consumer unmounts */
  readonly abortController: AbortController;
  renewalTimeout: number | undefined;
  renewalIntervalMilliseconds: number;
  isRenewalRunning: boolean;
  isRenewalRequested: boolean;
  /**
   * The first renewal of the session ended. The snapshots start after it,
   * thus no value falls between the snapshot and the first delivery.
   */
  hasRenewed: boolean;
  /** The next renewal requests a snapshot, for example after a change of the scope */
  isSnapshotAfterRenewalRequested: boolean;
  /** The capabilities whose lease can exist on the server */
  readonly leaseCapabilityIds: Set<StateCapabilityId>;
  /** The relay sends the new values to the channel of this consumer */
  isLeaseValid: boolean;
  snapshotTimeout: number | undefined;
  isSnapshotRunning: boolean;
  isSnapshotRequested: boolean;
  /** Aborts the current snapshot when a change of the scope replaces it */
  snapshotAbortController: AbortController | null;
}

const toProblem = (error: unknown) => {
  if (error instanceof TRPCClientError) {
    const code: unknown = (error.data as { code?: unknown } | undefined)?.code;
    if (code === "UNAUTHORIZED") return CurrentStatesProblem.SessionExpired;
    if (code === "FORBIDDEN") return CurrentStatesProblem.Forbidden;
    if (code === "CONFLICT") return CurrentStatesProblem.TooManyConsumers;
  }

  return CurrentStatesProblem.RequestFailed;
};

const isSameList = <Item>(first: readonly Item[], second: readonly Item[]) =>
  first.length === second.length &&
  first.every((item, index) => item === second[index]);

const isSameScope = (first: CurrentStateScope, second: CurrentStateScope) =>
  isSameList(first.ownerCitizenIds, second.ownerCitizenIds) &&
  isSameList(first.capabilityIds, second.capabilityIds);

const isEmptyScope = (scope: CurrentStateScope) =>
  scope.ownerCitizenIds.length <= 0 || scope.capabilityIds.length <= 0;

/**
 * The consumer client of the states for a control UI, for example the
 * lineup status (see "Delivery to the consumers" of
 * `docs/remote-control-program/README.md`): one watch lease for each
 * capability, the snapshots of the app, and the realtime events of the own
 * channel. `useSyncExternalStore()` reads its state.
 *
 * The order: first the watch leases, then the snapshot, thus no value falls
 * between the snapshot and the first delivery. The consumer reads a new
 * snapshot after each subscription of the channel (also after a reconnect of
 * the realtime service), after a lease that was not continuous, after a
 * change of the scope, and at an interval (see
 * `SNAPSHOT_INTERVAL_MILLISECONDS`). The browser runtime supplies no states,
 * thus all values come from the relay.
 */
export class CurrentStatesConsumer {
  readonly #client: TrpcClient;
  readonly #initialState: CurrentStatesConsumerState;
  #state: CurrentStatesConsumerState;
  readonly #listeners = new Set<() => void>();
  readonly #problems = new Map<ProblemSource, CurrentStatesProblem>();
  #session: Session | null = null;
  /** The subscription of the channel of the viewer is ready */
  #isRealtimeSubscribed = false;

  constructor(client: TrpcClient, scope: CurrentStateScope) {
    this.#client = client;
    this.#initialState = {
      scope,
      store: EMPTY_CURRENT_STATE_STORE,
      problem: null,
      serverClockOffsetMilliseconds: 0,
    };
    this.#state = this.#initialState;
  }

  /** For `useSyncExternalStore()` */
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  getSnapshot = () => this.#state;

  getServerSnapshot = () => this.#initialState;

  /** For `watchRealtimeChannel()` on the channel of the own citizen */
  readonly realtimeHandlers: RealtimeChannelHandlers = {
    onEvent: (data) => {
      this.#handleRealtimeEvent(data);
    },
    onSubscribed: () => {
      this.#isRealtimeSubscribed = true;
      // The events between the loss and the subscription are lost. Before the first renewal, the renewal requests the snapshot.
      if (this.#session?.hasRenewed) this.#requestSnapshot(this.#session);
    },
    onUnsubscribed: () => {
      this.#isRealtimeSubscribed = false;
      if (this.#session) this.#planSnapshot(this.#session);
    },
  };

  /** Starts a new session with a new consumer id */
  start() {
    this.stop();

    const session: Session = {
      consumerId: crypto.randomUUID(),
      abortController: new AbortController(),
      renewalTimeout: undefined,
      renewalIntervalMilliseconds: DEFAULT_RENEWAL_INTERVAL_MILLISECONDS,
      isRenewalRunning: false,
      isRenewalRequested: false,
      hasRenewed: false,
      isSnapshotAfterRenewalRequested: true,
      leaseCapabilityIds: new Set(),
      isLeaseValid: false,
      snapshotTimeout: undefined,
      isSnapshotRunning: false,
      isSnapshotRequested: false,
      snapshotAbortController: null,
    };
    this.#session = session;
    this.#problems.clear();
    this.#setState({ ...this.#initialState, scope: this.#state.scope });

    window.addEventListener("pagehide", this.#handlePageHide);
    window.addEventListener("pageshow", this.#handlePageShow);

    void this.#renew(session);
  }

  /** Ends the session and its watch leases */
  stop() {
    const session = this.#session;
    if (!session) return;

    this.#session = null;
    session.abortController.abort();
    window.clearTimeout(session.renewalTimeout);
    window.clearTimeout(session.snapshotTimeout);
    window.removeEventListener("pagehide", this.#handlePageHide);
    window.removeEventListener("pageshow", this.#handlePageShow);

    this.#endLeases(session);
  }

  /** Different owners or capabilities need new leases and a new snapshot */
  setScope(scope: CurrentStateScope) {
    if (isSameScope(this.#state.scope, scope)) return;

    this.#setState({
      scope,
      store: retainCurrentStatesInScope(this.#state.store, scope),
    });

    const session = this.#session;
    if (!session) return;

    session.snapshotAbortController?.abort();
    // The leases contain the owners. The renewal requests the snapshot after them.
    session.isSnapshotAfterRenewalRequested = true;
    void this.#renew(session);
  }

  #setState(partialState: Partial<CurrentStatesConsumerState>) {
    this.#state = { ...this.#state, ...partialState };
    for (const listener of this.#listeners) listener();
  }

  #setProblem(source: ProblemSource, problem: CurrentStatesProblem | null) {
    if (problem === null) this.#problems.delete(source);
    else this.#problems.set(source, problem);

    let mostSevereProblem: CurrentStatesProblem | null = null;
    for (const candidate of this.#problems.values())
      if (
        mostSevereProblem === null ||
        PROBLEM_SEVERITY[candidate] > PROBLEM_SEVERITY[mostSevereProblem]
      )
        mostSevereProblem = candidate;

    if (mostSevereProblem !== this.#state.problem)
      this.#setState({ problem: mostSevereProblem });

    // Without access, no value stays (principle 5)
    if (isAccessProblem(problem) && this.#state.store.size > 0)
      this.#setState({ store: EMPTY_CURRENT_STATE_STORE });
  }

  #isCurrent(session: Session) {
    return this.#session === session;
  }

  /**
   * The app refused the leases, thus it refuses the snapshots too. The next
   * renewal tries again, and requests a snapshot after a new lease.
   */
  #isAccessRefused() {
    return isAccessProblem(this.#problems.get(ProblemSource.Lease));
  }

  #createSignal(session: Session) {
    return AbortSignal.any([
      session.abortController.signal,
      AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS),
    ]);
  }

  /** Renews the watch leases, requests a snapshot when necessary, then plans the next renewal */
  async #renew(session: Session) {
    if (session.isRenewalRunning) {
      session.isRenewalRequested = true;
      return;
    }

    session.isRenewalRunning = true;
    window.clearTimeout(session.renewalTimeout);

    const { scope } = this.#state;
    // An empty list of owners covers all owners that the viewer can read
    if (isEmptyScope(scope)) {
      this.#endLeases(session);
      this.#setProblem(ProblemSource.Lease, null);
      window.clearTimeout(session.snapshotTimeout);
    } else {
      await this.#renewLeases(session, scope);
      if (!this.#isCurrent(session)) return;
    }

    session.isRenewalRunning = false;
    session.hasRenewed = true;

    session.renewalTimeout = window.setTimeout(() => {
      void this.#renew(session);
    }, session.renewalIntervalMilliseconds);

    if (session.isRenewalRequested) {
      session.isRenewalRequested = false;
      void this.#renew(session);
    }
  }

  async #renewLeases(session: Session, scope: CurrentStateScope) {
    // A lease of a capability outside of the scope ends
    for (const capabilityId of session.leaseCapabilityIds)
      if (!scope.capabilityIds.includes(capabilityId))
        this.#endLease(session, capabilityId);

    let isSnapshotNecessary = session.isSnapshotAfterRenewalRequested;
    session.isSnapshotAfterRenewalRequested = false;
    try {
      const results = await Promise.all(
        scope.capabilityIds.map((capabilityId) => {
          session.leaseCapabilityIds.add(capabilityId);

          return this.#client.remoteControlProgram.renewWatchLease.mutate(
            {
              consumer_id: session.consumerId,
              capability_id: capabilityId,
              owner_citizen_ids: [...scope.ownerCitizenIds],
            },
            { signal: this.#createSignal(session) },
          );
        }),
      );
      if (!this.#isCurrent(session)) return;

      // Null: the app has no relay service, thus only the snapshots give new values
      session.isLeaseValid = results.every(({ lease }) => lease !== null);
      for (const { lease } of results) {
        if (lease === null) continue;

        session.renewalIntervalMilliseconds = lease.renewalIntervalMilliseconds;
        if (!lease.isContinuous) isSnapshotNecessary = true;
      }
      this.#setProblem(ProblemSource.Lease, null);
    } catch (error) {
      if (!this.#isCurrent(session)) return;

      session.isLeaseValid = false;
      this.#setProblem(ProblemSource.Lease, toProblem(error));
      isSnapshotNecessary = true;
    }

    if (isSnapshotNecessary) this.#requestSnapshot(session);
    else this.#planSnapshot(session);
  }

  #endLease(session: Session, capabilityId: StateCapabilityId) {
    session.leaseCapabilityIds.delete(capabilityId);

    // Best effort: without the end, the lease expires after some minutes
    void this.#client.remoteControlProgram.endWatchLease
      .mutate(
        { consumer_id: session.consumerId, capability_id: capabilityId },
        { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS) },
      )
      .catch(() => undefined);
  }

  #endLeases(session: Session) {
    session.isLeaseValid = false;
    for (const capabilityId of session.leaseCapabilityIds)
      this.#endLease(session, capabilityId);
  }

  /** The page goes into the back-forward cache, or it closes */
  #handlePageHide = () => {
    const session = this.#session;
    if (session) this.#endLeases(session);
  };

  /** The page comes back from the back-forward cache */
  #handlePageShow = (event: PageTransitionEvent) => {
    const session = this.#session;
    if (!session || !event.persisted) return;

    void this.#renew(session);
  };

  #handleRealtimeEvent(data: unknown) {
    if (!this.#session) return;

    const result = stateDeliveryEventPayloadSchema.safeParse(data);
    if (!result.success) return;

    const store = applyDeliveredCurrentStates(
      this.#state.store,
      result.data.states,
      this.#state.scope,
    );
    if (store !== this.#state.store) this.#setState({ store });
  }

  #planSnapshot(session: Session) {
    window.clearTimeout(session.snapshotTimeout);
    if (isEmptyScope(this.#state.scope) || this.#isAccessRefused()) return;

    const intervalMilliseconds =
      this.#isRealtimeSubscribed && session.isLeaseValid
        ? SNAPSHOT_INTERVAL_MILLISECONDS
        : SNAPSHOT_INTERVAL_WITHOUT_REALTIME_MILLISECONDS;
    session.snapshotTimeout = window.setTimeout(() => {
      this.#requestSnapshot(session);
    }, intervalMilliseconds);
  }

  #requestSnapshot(session: Session) {
    session.isSnapshotRequested = true;
    void this.#readSnapshots(session);
  }

  /** Reads the requested snapshots one after the other, then plans the next one */
  async #readSnapshots(session: Session) {
    if (session.isSnapshotRunning) return;
    session.isSnapshotRunning = true;
    window.clearTimeout(session.snapshotTimeout);

    while (this.#isCurrent(session) && session.isSnapshotRequested) {
      session.isSnapshotRequested = false;
      await this.#readSnapshot(session);
    }

    session.isSnapshotRunning = false;
    if (this.#isCurrent(session)) this.#planSnapshot(session);
  }

  async #readSnapshot(session: Session) {
    const { scope } = this.#state;
    if (isEmptyScope(scope) || this.#isAccessRefused()) return;

    const snapshotAbortController = new AbortController();
    session.snapshotAbortController = snapshotAbortController;

    try {
      const requestedAt = Date.now();
      const snapshot =
        await this.#client.remoteControlProgram.readCurrentStates.query(
          {
            owner_citizen_ids: [...scope.ownerCitizenIds],
            capability_ids: [...scope.capabilityIds],
          },
          {
            signal: AbortSignal.any([
              snapshotAbortController.signal,
              this.#createSignal(session),
            ]),
          },
        );
      const answeredAt = Date.now();
      if (!this.#isCurrent(session)) return;
      if (snapshotAbortController.signal.aborted) return;

      this.#setState({
        store: applyCurrentStateSnapshot(
          this.#state.store,
          snapshot.states,
          scope,
        ),
        serverClockOffsetMilliseconds: getServerClockOffsetMilliseconds(
          snapshot.serverTime,
          requestedAt,
          answeredAt,
        ),
      });
      this.#setProblem(ProblemSource.Snapshot, null);
    } catch (error) {
      if (!this.#isCurrent(session)) return;
      // A change of the scope replaced the snapshot and requested a new one
      if (snapshotAbortController.signal.aborted) return;

      this.#setProblem(ProblemSource.Snapshot, toProblem(error));
    }
  }
}
