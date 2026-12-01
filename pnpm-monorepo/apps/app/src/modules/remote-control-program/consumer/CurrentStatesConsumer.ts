import type { api } from "@/trpc/react";
import type {
  WatchCurrentStatesOutput,
  WatchLeaseRenewalResult,
} from "@sam-monorepo/application";
import {
  ACCESS_CHANGED_EVENT_NAME,
  STATE_DELIVERY_EVENT_NAME,
  stateDeliveryEventPayloadSchema,
  WatchLeaseRenewal,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import {
  ConsumerProblem,
  getMostSevereProblem,
  isAccessProblem,
  toConsumerProblem,
} from "./consumerProblem";
import {
  applyCurrentStateSnapshot,
  applyDeliveredCurrentStates,
  EMPTY_CURRENT_STATE_STORE,
  getNextAccessEnd,
  getServerClockOffsetMilliseconds,
  removeEndedAccess,
  retainCurrentStatesInScope,
  type CurrentStateScope,
  type CurrentStateStore,
} from "./currentStates";
import type { RealtimeChannelHandlers } from "./realtimeChannel";

export type TrpcClient = ReturnType<typeof api.useUtils>["client"];

interface RequestOptions {
  readonly signal: AbortSignal;
}

/**
 * The procedure of a control UI that renews its watch leases when the
 * renewal is due and reads its snapshot (see `watchCurrentStates()` of the
 * application package). Each control UI has its own procedure, which checks
 * its own permission (decision 24 of `docs/remote-control-program/README.md`).
 */
export interface CurrentStatesProcedures {
  readonly watchCurrentStates: (
    input: {
      consumer_id: string;
      owner_citizen_ids: string[];
      capability_ids: StateCapabilityId[];
      renew_lease: boolean;
    },
    options: RequestOptions,
  ) => Promise<WatchCurrentStatesOutput>;
}

/**
 * The renewal interval before the first renewal. The answer of a renewal
 * gives the interval of the application package. While the realtime
 * delivery works, the consumer sends its request at this interval: the
 * relay sends nothing after the end of a grant, the request removes the
 * values of a viewer who lost the access in a different way (for example a
 * removed role) within this time, and the request at the end of an access
 * and after `ACCESS_CHANGED_EVENT_NAME` covers the rest (principle 5).
 */
const DEFAULT_RENEWAL_INTERVAL_MILLISECONDS = 60_000;

/**
 * The interval of the requests without the realtime delivery, for example
 * without a relay service, without a connection to the realtime service,
 * with too many consumers, or after a failed request. It is far below the
 * stale time, thus a value of a runtime that sends does not become stale.
 */
const REQUEST_INTERVAL_WITHOUT_REALTIME_MILLISECONDS = 5_000;

/** The renewal and the snapshot need some small queries */
const REQUEST_TIMEOUT_MILLISECONDS = 10_000;

/** A longer delay of `setTimeout()` runs the callback at once */
const MAXIMUM_TIMEOUT_MILLISECONDS = 2 ** 31 - 1;

enum ProblemSource {
  /** The last renewal of the leases */
  Lease = "lease",
  /** The last request */
  Request = "request",
}

export interface CurrentStatesConsumerState {
  readonly scope: CurrentStateScope;
  readonly store: CurrentStateStore;
  readonly problem: ConsumerProblem | null;
  /**
   * The time of SAM minus the clock of the browser, from the last answer.
   * 0 before the first answer.
   */
  readonly serverClockOffsetMilliseconds: number;
}

/** The data of one mount of the consumer. A new mount starts a new session. */
interface Session {
  /** A random id for the watch leases, kept while the consumer is mounted */
  readonly consumerId: string;
  /** Aborts the requests of the session when the consumer unmounts */
  readonly abortController: AbortController;
  requestTimeout: number | undefined;
  /** The time of `requestTimeout` (`Date.now()`) */
  requestDueAt: number | null;
  /** Removes the values at the next end of the access */
  accessEndTimeout: number | undefined;
  isRequestRunning: boolean;
  /** A request waits for the running request, or for a visible tab */
  isRequestPending: boolean;
  /** Aborts the running request when a change of the scope replaces it */
  requestAbortController: AbortController | null;
  /**
   * The keys of the store that a delivery or the end of an access changed
   * since the start of the last request. Its snapshot keeps these changes
   * (see `applyCurrentStateSnapshot()`).
   */
  readonly changedKeys: Set<string>;
  /**
   * `Date.now()` at the start of the request of the last renewal. Null: the
   * next request renews the leases.
   */
  renewedAt: number | null;
  renewalIntervalMilliseconds: number;
  /**
   * The capabilities of the leases that a renewal made. A lease of a request
   * without an answer can also exist: it expires without an end.
   */
  readonly leaseCapabilityIds: Set<StateCapabilityId>;
  /** The relay sends the new values to the channel of this consumer */
  isLeaseValid: boolean;
}

const isSameList = <Item>(first: readonly Item[], second: readonly Item[]) =>
  first.length === second.length &&
  first.every((item, index) => item === second[index]);

const isSameScope = (first: CurrentStateScope, second: CurrentStateScope) =>
  isSameList(first.ownerCitizenIds, second.ownerCitizenIds) &&
  isSameList(first.capabilityIds, second.capabilityIds);

const isEmptyScope = (scope: CurrentStateScope) =>
  scope.ownerCitizenIds.length <= 0 || scope.capabilityIds.length <= 0;

/** A hidden tab sends no requests */
const isPageVisible = () => document.visibilityState !== "hidden";

/**
 * The consumer client of the states for a control UI, for example the
 * lineup status (see "Delivery to the consumers" of
 * `docs/remote-control-program/README.md`): one request that renews the
 * watch leases when the renewal is due and reads the snapshot, and the
 * realtime events of the own channel. `useSyncExternalStore()` reads its
 * state. The browser runtime supplies no states, thus all values come from
 * the relay.
 *
 * The consumer sends the request at the renewal interval while the realtime
 * delivery works, else every 5 seconds. It sends it at once after each
 * subscription of the channel (also after a reconnect of the realtime
 * service), after a change of the scope, after `ACCESS_CHANGED_EVENT_NAME`,
 * and at the end of an access, when it also removes the values of the
 * access (principle 5). A hidden tab sends no requests: it sends one when it
 * is visible again.
 */
export class CurrentStatesConsumer {
  readonly #client: TrpcClient;
  readonly #procedures: CurrentStatesProcedures;
  readonly #initialState: CurrentStatesConsumerState;
  #state: CurrentStatesConsumerState;
  readonly #listeners = new Set<() => void>();
  readonly #problems = new Map<ProblemSource, ConsumerProblem>();
  #session: Session | null = null;
  /** The subscription of the channel of the viewer is ready */
  #isRealtimeSubscribed = false;

  constructor(
    client: TrpcClient,
    procedures: CurrentStatesProcedures,
    scope: CurrentStateScope,
  ) {
    this.#client = client;
    this.#procedures = procedures;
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
    events: {
      [STATE_DELIVERY_EVENT_NAME]: (data) => {
        this.#handleStateDelivery(data);
      },
      [ACCESS_CHANGED_EVENT_NAME]: () => {
        if (this.#session) this.#requestNow(this.#session);
      },
    },
    onSubscribed: () => {
      this.#isRealtimeSubscribed = true;
      // The events between the loss and the subscription are lost
      if (this.#session) this.#requestNow(this.#session);
    },
    onUnsubscribed: () => {
      this.#isRealtimeSubscribed = false;
      if (this.#session && !this.#session.isRequestRunning)
        this.#planRequest(this.#session);
    },
  };

  /** Starts a new session with a new consumer id */
  start() {
    this.stop();

    const session: Session = {
      consumerId: crypto.randomUUID(),
      abortController: new AbortController(),
      requestTimeout: undefined,
      requestDueAt: null,
      accessEndTimeout: undefined,
      isRequestRunning: false,
      isRequestPending: false,
      requestAbortController: null,
      changedKeys: new Set(),
      renewedAt: null,
      renewalIntervalMilliseconds: DEFAULT_RENEWAL_INTERVAL_MILLISECONDS,
      leaseCapabilityIds: new Set(),
      isLeaseValid: false,
    };
    this.#session = session;
    this.#problems.clear();
    this.#setState({ ...this.#initialState, scope: this.#state.scope });

    window.addEventListener("pagehide", this.#handlePageHide);
    window.addEventListener("pageshow", this.#handlePageShow);
    document.addEventListener("visibilitychange", this.#handleVisibilityChange);

    this.#requestNow(session);
  }

  /** Ends the session and its watch leases */
  stop() {
    const session = this.#session;
    if (!session) return;

    this.#session = null;
    session.abortController.abort();
    this.#clearTimers(session);
    window.removeEventListener("pagehide", this.#handlePageHide);
    window.removeEventListener("pageshow", this.#handlePageShow);
    document.removeEventListener(
      "visibilitychange",
      this.#handleVisibilityChange,
    );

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

    // A lease of a capability outside of the scope ends
    for (const capabilityId of session.leaseCapabilityIds)
      if (!scope.capabilityIds.includes(capabilityId))
        this.#endLease(session, capabilityId);

    // The leases contain the owners
    session.renewedAt = null;
    session.requestAbortController?.abort();
    this.#requestNow(session);
  }

  #setState(partialState: Partial<CurrentStatesConsumerState>) {
    this.#state = { ...this.#state, ...partialState };
    for (const listener of this.#listeners) listener();
  }

  /**
   * A change of the store between the snapshots: a delivery or the end of an
   * access. False when nothing changed.
   */
  #changeStore(session: Session, store: CurrentStateStore) {
    if (store === this.#state.store) return false;

    for (const [key, entry] of store)
      if (entry !== this.#state.store.get(key)) session.changedKeys.add(key);
    this.#setState({ store });
    return true;
  }

  #setProblem(source: ProblemSource, problem: ConsumerProblem | null) {
    if (problem === null) this.#problems.delete(source);
    else this.#problems.set(source, problem);

    const mostSevereProblem = getMostSevereProblem(this.#problems.values());
    if (mostSevereProblem !== this.#state.problem)
      this.#setState({ problem: mostSevereProblem });

    // Without access, no value stays (principle 5)
    if (isAccessProblem(problem) && this.#state.store.size > 0)
      this.#setState({ store: EMPTY_CURRENT_STATE_STORE });
  }

  #isCurrent(session: Session) {
    return this.#session === session;
  }

  /** The app refused the last request: the consumer tries again at the renewal interval */
  #isAccessRefused() {
    return isAccessProblem(this.#problems.get(ProblemSource.Request));
  }

  #clearTimers(session: Session) {
    window.clearTimeout(session.requestTimeout);
    session.requestDueAt = null;
    window.clearTimeout(session.accessEndTimeout);
  }

  #requestNow(session: Session) {
    session.isRequestPending = true;
    void this.#runRequests(session);
  }

  /** Sends the requested requests one after the other, then plans the next one */
  async #runRequests(session: Session) {
    if (session.isRequestRunning) return;
    session.isRequestRunning = true;
    window.clearTimeout(session.requestTimeout);
    session.requestDueAt = null;

    while (
      this.#isCurrent(session) &&
      session.isRequestPending &&
      isPageVisible()
    ) {
      session.isRequestPending = false;
      await this.#watch(session);
    }

    session.isRequestRunning = false;
    if (!this.#isCurrent(session)) return;

    this.#planRequest(session);
    this.#planAccessEnd(session);
  }

  /** Plans the next request after the interval of the current state */
  #planRequest(session: Session) {
    window.clearTimeout(session.requestTimeout);
    session.requestDueAt = null;
    if (!isPageVisible() || isEmptyScope(this.#state.scope)) return;

    const intervalMilliseconds =
      this.#isAccessRefused() ||
      (this.#isRealtimeSubscribed && session.isLeaseValid)
        ? session.renewalIntervalMilliseconds
        : REQUEST_INTERVAL_WITHOUT_REALTIME_MILLISECONDS;
    this.#setRequestTimeout(session, intervalMilliseconds);
  }

  /** Plans a request within the time, unless an earlier request is due */
  #planRequestWithin(session: Session, milliseconds: number) {
    // The tab sends a request at once when it is visible again
    if (!isPageVisible()) return;
    if (session.isRequestRunning) {
      session.isRequestPending = true;
      return;
    }
    if (
      session.requestDueAt !== null &&
      session.requestDueAt <= Date.now() + milliseconds
    )
      return;

    window.clearTimeout(session.requestTimeout);
    this.#setRequestTimeout(session, milliseconds);
  }

  #setRequestTimeout(session: Session, milliseconds: number) {
    session.requestDueAt = Date.now() + milliseconds;
    session.requestTimeout = window.setTimeout(() => {
      session.requestDueAt = null;
      this.#requestNow(session);
    }, milliseconds);
  }

  #createSignal(session: Session, requestAbortController: AbortController) {
    return AbortSignal.any([
      session.abortController.signal,
      requestAbortController.signal,
      AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS),
    ]);
  }

  /** One request: the renewal of the leases when it is due, and the snapshot */
  async #watch(session: Session) {
    const { scope } = this.#state;
    // An empty list of owners would watch all owners that the viewer can read
    if (isEmptyScope(scope)) {
      this.#endLeases(session);
      this.#setProblem(ProblemSource.Lease, null);
      this.#setProblem(ProblemSource.Request, null);
      return;
    }

    const requestedAt = Date.now();
    const isRenewalDue =
      session.renewedAt === null ||
      requestedAt - session.renewedAt >= session.renewalIntervalMilliseconds;

    const requestAbortController = new AbortController();
    session.requestAbortController = requestAbortController;
    session.changedKeys.clear();

    try {
      const { renewal, serverTime, states } =
        await this.#procedures.watchCurrentStates(
          {
            consumer_id: session.consumerId,
            owner_citizen_ids: [...scope.ownerCitizenIds],
            capability_ids: [...scope.capabilityIds],
            renew_lease: isRenewalDue,
          },
          { signal: this.#createSignal(session, requestAbortController) },
        );
      const answeredAt = Date.now();
      if (!this.#isCurrent(session)) return;
      // A change of the scope replaced the request and requested a new one
      if (requestAbortController.signal.aborted) return;

      this.#applyRenewal(session, renewal, scope, requestedAt);
      this.#setState({
        store: applyCurrentStateSnapshot(this.#state.store, states, scope, {
          changedKeys: session.changedKeys,
          accessEndOffsetMilliseconds: answeredAt - serverTime.getTime(),
        }),
        serverClockOffsetMilliseconds: getServerClockOffsetMilliseconds(
          serverTime,
          requestedAt,
          answeredAt,
        ),
      });
      this.#setProblem(ProblemSource.Request, null);
    } catch (error) {
      if (!this.#isCurrent(session)) return;
      if (requestAbortController.signal.aborted) return;

      // The short interval tries again soon. The next request renews the leases: a valid lease brings back the renewal interval.
      session.isLeaseValid = false;
      session.renewedAt = null;
      this.#setProblem(ProblemSource.Request, toConsumerProblem(error));
    }
  }

  #applyRenewal(
    session: Session,
    renewal: WatchLeaseRenewalResult,
    scope: CurrentStateScope,
    requestedAt: number,
  ) {
    const { status } = renewal;
    switch (status) {
      case WatchLeaseRenewal.Renewed:
        for (const capabilityId of scope.capabilityIds)
          session.leaseCapabilityIds.add(capabilityId);
        session.renewedAt = requestedAt;
        session.renewalIntervalMilliseconds =
          renewal.lease.renewalIntervalMilliseconds;
        session.isLeaseValid = true;
        this.#setProblem(ProblemSource.Lease, null);
        break;

      case WatchLeaseRenewal.NotRequested:
        break;

      case WatchLeaseRenewal.WithoutRelay:
        session.renewedAt = requestedAt;
        session.isLeaseValid = false;
        this.#setProblem(ProblemSource.Lease, null);
        break;

      case WatchLeaseRenewal.TooManyLeases:
        session.renewedAt = requestedAt;
        session.isLeaseValid = false;
        this.#setProblem(ProblemSource.Lease, ConsumerProblem.TooManyConsumers);
        break;

      default:
        throw new Error(
          `Unknown watch lease renewal: ${status satisfies never}`,
        );
    }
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
    session.renewedAt = null;
    for (const capabilityId of session.leaseCapabilityIds)
      this.#endLease(session, capabilityId);
  }

  /** Plans the removal of the values at the next end of the access */
  #planAccessEnd(session: Session) {
    window.clearTimeout(session.accessEndTimeout);
    if (!isPageVisible()) return;

    const accessEnd = getNextAccessEnd(this.#state.store);
    if (accessEnd === null) return;

    session.accessEndTimeout = window.setTimeout(
      () => {
        this.#handleAccessEnd(session);
      },
      Math.min(
        Math.max(0, accessEnd - Date.now()),
        MAXIMUM_TIMEOUT_MILLISECONDS,
      ),
    );
  }

  /** Removes the values whose access ended. False when no access ended. */
  #removeEndedAccess(session: Session) {
    return this.#changeStore(
      session,
      removeEndedAccess(this.#state.store, Date.now()),
    );
  }

  /** Removes the values of the ended access, then reads again */
  #handleAccessEnd(session: Session) {
    if (!this.#isCurrent(session)) return;

    if (this.#removeEndedAccess(session)) this.#requestNow(session);
    else this.#planAccessEnd(session);
  }

  #handleVisibilityChange = () => {
    const session = this.#session;
    if (!session) return;

    if (!isPageVisible()) {
      this.#clearTimers(session);
      return;
    }

    this.#removeEndedAccess(session);
    this.#requestNow(session);
  };

  /** The page goes into the back-forward cache, or it closes */
  #handlePageHide = () => {
    const session = this.#session;
    if (session) this.#endLeases(session);
  };

  /** The page comes back from the back-forward cache */
  #handlePageShow = (event: PageTransitionEvent) => {
    const session = this.#session;
    if (!session || !event.persisted) return;

    this.#requestNow(session);
  };

  #handleStateDelivery(data: unknown) {
    const session = this.#session;
    if (!session || this.#isAccessRefused()) return;

    const result = stateDeliveryEventPayloadSchema.safeParse(data);
    if (!result.success) return;

    const { store, isSnapshotNecessary } = applyDeliveredCurrentStates(
      this.#state.store,
      result.data.states,
      this.#state.scope,
    );
    this.#changeStore(session, store);
    /**
     * A new grant, or a value that the relay checked before the end of the
     * access. Not at once: when the relay and the app do not agree for a
     * longer time, the values of each delivery do not cause a request.
     */
    if (isSnapshotNecessary)
      this.#planRequestWithin(
        session,
        REQUEST_INTERVAL_WITHOUT_REALTIME_MILLISECONDS,
      );
  }
}
