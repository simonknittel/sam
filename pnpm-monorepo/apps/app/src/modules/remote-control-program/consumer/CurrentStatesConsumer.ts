import { KEEPALIVE_REQUEST_CONTEXT } from "@/trpc/keepaliveRequest";
import type { api } from "@/trpc/react";
import type {
  WatchCurrentStatesOutput,
  WatchLeaseRenewalResult,
} from "@sam-monorepo/application";
import {
  ACCESS_CHANGED_EVENT_NAME,
  GRPC_CONNECTOR,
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
  hasNewAccess,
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
 * its own permission (decision 24 of `docs/architecture/remote-control-program/README.md`).
 */
export type WatchCurrentStatesProcedure = (
  input: {
    consumer_id: string;
    owner_citizen_ids: string[];
    capability_ids: StateCapabilityId[];
    renew_lease: boolean;
  },
  options: RequestOptions,
) => Promise<WatchCurrentStatesOutput>;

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

/**
 * The time until the next request when the snapshot has no value, but the
 * relay delivered one (see `CurrentStateSnapshotResult`): one block of the
 * history lane, and 2 seconds for its upload. Then the database has the
 * value, or the value leaves.
 */
const UNCONFIRMED_STATE_REQUEST_INTERVAL_MILLISECONDS =
  GRPC_CONNECTOR.historyBlockMilliseconds + 2_000;

/**
 * A tab that is hidden for this time pauses the consumer. A short look at a
 * different tab or window thus needs no request and no new subscription.
 */
const HIDDEN_TAB_PAUSE_DELAY_MILLISECONDS = 5_000;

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

/**
 * The watch leases of one subscription of the channel. A new subscription
 * starts with new leases and a new consumer id: the relay then sends the full
 * states at once, not only their changes. Thus a late end of the old leases
 * also cannot end the new ones.
 */
interface WatchLeases {
  readonly consumerId: string;
  /**
   * The capabilities of the leases that a renewal made. A lease of a request
   * without an answer can also exist: it expires without an end.
   */
  readonly capabilityIds: Set<StateCapabilityId>;
  /**
   * `Date.now()` at the start of the request of the last renewal. Null: the
   * next request renews the leases.
   */
  renewedAt: number | null;
  /** The relay sends the new values to the channel of the viewer */
  isValid: boolean;
}

const createWatchLeases = (): WatchLeases => ({
  consumerId: crypto.randomUUID(),
  capabilityIds: new Set(),
  renewedAt: null,
  isValid: false,
});

/** The data of one mount of the consumer. A new mount starts a new session. */
interface Session {
  /** Aborts the requests of the session when the consumer unmounts */
  readonly abortController: AbortController;
  /**
   * Nobody sees the page: no requests, no leases and no subscription of the
   * channel. The last values stay.
   */
  isPaused: boolean;
  /** Pauses the consumer some time after the tab is hidden */
  pauseTimeout: number | undefined;
  requestTimeout: number | undefined;
  /** The time of `requestTimeout` (`Date.now()`) */
  requestDueAt: number | null;
  /** Removes the values at the next end of the access */
  accessEndTimeout: number | undefined;
  isRequestRunning: boolean;
  /** A request waits for the running request, or for the end of the pause */
  isRequestPending: boolean;
  /** Aborts the running request when a change of the scope replaces it */
  requestAbortController: AbortController | null;
  /**
   * The keys of the store that a delivery or the end of an access changed
   * since the start of the last request. Its snapshot keeps these changes
   * (see `applyCurrentStateSnapshot()`).
   */
  readonly changedKeys: Set<string>;
  /** See `CurrentStateSnapshotResult` */
  hasUnconfirmedState: boolean;
  leases: WatchLeases;
  renewalIntervalMilliseconds: number;
}

/**
 * Subscribes to the channel of the viewer (see `watchRealtimeChannel()`).
 * Gives the function that ends the subscription.
 */
export type SubscribeToChannel = (
  handlers: RealtimeChannelHandlers,
) => () => void;

const isSameList = <Item>(first: readonly Item[], second: readonly Item[]) =>
  first.length === second.length &&
  first.every((item, index) => item === second[index]);

const isSameScope = (first: CurrentStateScope, second: CurrentStateScope) =>
  isSameList(first.ownerCitizenIds, second.ownerCitizenIds) &&
  isSameList(first.capabilityIds, second.capabilityIds);

const isEmptyScope = (scope: CurrentStateScope) =>
  scope.ownerCitizenIds.length <= 0 || scope.capabilityIds.length <= 0;

const isPageVisible = () => document.visibilityState !== "hidden";

/**
 * The consumer client of the states for a control UI, for example the
 * lineup status (see "Delivery to the consumers" of
 * `docs/architecture/remote-control-program/README.md`): one request that renews the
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
 * access (principle 5).
 *
 * The leases exist only while the channel is subscribed: the relay sends the
 * full states at once after a new lease, and nobody gets them without the
 * subscription. Thus the first request usually only reads the snapshot.
 *
 * A hidden tab pauses the consumer: it ends its leases and leaves the
 * channel, thus the relay and the desktop companion stop the live lane when
 * nobody else watches. No control UI of the states shows while its tab is
 * hidden (the overlay of the Log Analyzer has its own consumer). The end of
 * the pause starts all again at once, with the last values until then.
 */
export class CurrentStatesConsumer {
  readonly #client: TrpcClient;
  readonly #watchCurrentStates: WatchCurrentStatesProcedure;
  readonly #initialState: CurrentStatesConsumerState;
  #state: CurrentStatesConsumerState;
  readonly #listeners = new Set<() => void>();
  readonly #problems = new Map<ProblemSource, ConsumerProblem>();
  #session: Session | null = null;
  #subscribeToChannel: SubscribeToChannel | null = null;
  #unsubscribeFromChannel: (() => void) | null = null;
  /** The subscription of the channel of the viewer is ready */
  #isRealtimeSubscribed = false;

  constructor(
    client: TrpcClient,
    watchCurrentStates: WatchCurrentStatesProcedure,
    scope: CurrentStateScope,
  ) {
    this.#client = client;
    this.#watchCurrentStates = watchCurrentStates;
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

  readonly #realtimeHandlers: RealtimeChannelHandlers = {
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
      const session = this.#session;
      if (!session) return;

      // The events between the loss and the subscription are lost
      this.#replaceLeases(session);
      this.#requestNow(session);
    },
    onUnsubscribed: () => {
      this.#isRealtimeSubscribed = false;
      if (this.#session && !this.#session.isRequestRunning)
        this.#planRequest(this.#session);
    },
  };

  /**
   * Gives the channel of the own citizen to the consumer, which subscribes to
   * it while it runs. Returns the function that takes the channel away.
   */
  connectChannel(subscribeToChannel: SubscribeToChannel) {
    this.#subscribeToChannel = subscribeToChannel;
    if (this.#session && !this.#session.isPaused) this.#joinChannel();

    return () => {
      this.#subscribeToChannel = null;
      this.#leaveChannel();
    };
  }

  #joinChannel() {
    this.#unsubscribeFromChannel ??=
      this.#subscribeToChannel?.(this.#realtimeHandlers) ?? null;
  }

  #leaveChannel() {
    const unsubscribeFromChannel = this.#unsubscribeFromChannel;
    this.#unsubscribeFromChannel = null;
    unsubscribeFromChannel?.();
  }

  /** Starts a new session with new leases */
  start() {
    this.stop();

    const session: Session = {
      abortController: new AbortController(),
      isPaused: true,
      pauseTimeout: undefined,
      requestTimeout: undefined,
      requestDueAt: null,
      accessEndTimeout: undefined,
      isRequestRunning: false,
      isRequestPending: false,
      requestAbortController: null,
      changedKeys: new Set(),
      hasUnconfirmedState: false,
      leases: createWatchLeases(),
      renewalIntervalMilliseconds: DEFAULT_RENEWAL_INTERVAL_MILLISECONDS,
    };
    this.#session = session;
    this.#problems.clear();
    this.#setState({ ...this.#initialState, scope: this.#state.scope });

    window.addEventListener("pagehide", this.#handlePageHide);
    window.addEventListener("pageshow", this.#handleVisibilityChange);
    document.addEventListener("visibilitychange", this.#handleVisibilityChange);

    if (isPageVisible()) this.#resume(session);
  }

  /** Ends the session and its watch leases */
  stop() {
    const session = this.#session;
    if (!session) return;

    this.#session = null;
    session.abortController.abort();
    this.#clearTimers(session);
    window.removeEventListener("pagehide", this.#handlePageHide);
    window.removeEventListener("pageshow", this.#handleVisibilityChange);
    document.removeEventListener(
      "visibilitychange",
      this.#handleVisibilityChange,
    );

    this.#leaveChannel();
    this.#replaceLeases(session);
  }

  #pause(session: Session) {
    session.isPaused = true;
    this.#clearTimers(session);
    this.#leaveChannel();
    this.#replaceLeases(session);
  }

  #resume(session: Session) {
    this.#removeEndedAccess(session);
    // Before the end of the pause: a channel that is already subscribed then needs no second request
    this.#joinChannel();
    session.isPaused = false;
    this.#requestNow(session);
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
    this.#endLeases(
      session.leases,
      [...session.leases.capabilityIds].filter(
        (capabilityId) => !scope.capabilityIds.includes(capabilityId),
      ),
    );

    // The leases contain the owners
    session.leases.renewedAt = null;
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
    window.clearTimeout(session.pauseTimeout);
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
      !session.isPaused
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
    if (session.isPaused || isEmptyScope(this.#state.scope)) return;

    this.#setRequestTimeout(session, this.#getRequestInterval(session));
  }

  #getRequestInterval(session: Session) {
    if (this.#isAccessRefused()) return session.renewalIntervalMilliseconds;
    if (!this.#isRealtimeSubscribed || !session.leases.isValid)
      return REQUEST_INTERVAL_WITHOUT_REALTIME_MILLISECONDS;

    return session.hasUnconfirmedState
      ? UNCONFIRMED_STATE_REQUEST_INTERVAL_MILLISECONDS
      : session.renewalIntervalMilliseconds;
  }

  /** Plans a request within the time, unless an earlier request is due */
  #planRequestWithin(session: Session, milliseconds: number) {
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
      this.#replaceLeases(session);
      this.#setProblem(ProblemSource.Lease, null);
      this.#setProblem(ProblemSource.Request, null);
      return;
    }

    const { leases } = session;
    const requestedAt = Date.now();
    const isRenewalDue =
      this.#isRealtimeSubscribed &&
      (leases.renewedAt === null ||
        requestedAt - leases.renewedAt >= session.renewalIntervalMilliseconds);

    const requestAbortController = new AbortController();
    session.requestAbortController = requestAbortController;
    session.changedKeys.clear();

    try {
      const { renewal, serverTime, states } = await this.#watchCurrentStates(
        {
          consumer_id: leases.consumerId,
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

      this.#applyRenewal(session, leases, renewal, scope, requestedAt);
      const previousStore = this.#state.store;
      const { store, hasUnconfirmedState } = applyCurrentStateSnapshot(
        previousStore,
        states,
        scope,
        {
          changedKeys: session.changedKeys,
          accessEndOffsetMilliseconds: answeredAt - serverTime.getTime(),
        },
      );
      session.hasUnconfirmedState = hasUnconfirmedState;
      if (hasNewAccess(previousStore, store)) {
        // The relay service knows the new access and sends the full states only with new leases
        this.#replaceLeases(session);
        session.isRequestPending = true;
      }
      this.#setState({
        store,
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
      leases.isValid = false;
      leases.renewedAt = null;
      this.#setProblem(ProblemSource.Request, toConsumerProblem(error));
    }
  }

  #applyRenewal(
    session: Session,
    leases: WatchLeases,
    renewal: WatchLeaseRenewalResult,
    scope: CurrentStateScope,
    requestedAt: number,
  ) {
    const { status } = renewal;
    switch (status) {
      case WatchLeaseRenewal.Renewed:
        for (const capabilityId of scope.capabilityIds)
          leases.capabilityIds.add(capabilityId);
        leases.renewedAt = requestedAt;
        leases.isValid = true;
        session.renewalIntervalMilliseconds =
          renewal.lease.renewalIntervalMilliseconds;
        this.#setProblem(ProblemSource.Lease, null);
        // The leases ended during the request
        if (leases !== session.leases) this.#endLeases(leases);
        break;

      case WatchLeaseRenewal.NotRequested:
        break;

      case WatchLeaseRenewal.WithoutRelay:
        leases.renewedAt = requestedAt;
        leases.isValid = false;
        this.#setProblem(ProblemSource.Lease, null);
        break;

      case WatchLeaseRenewal.TooManyLeases:
        leases.renewedAt = requestedAt;
        leases.isValid = false;
        this.#setProblem(ProblemSource.Lease, ConsumerProblem.TooManyConsumers);
        break;

      default:
        throw new Error(
          `Unknown watch lease renewal: ${status satisfies never}`,
        );
    }
  }

  #endLeases(
    leases: WatchLeases,
    capabilityIds: StateCapabilityId[] = [...leases.capabilityIds],
  ) {
    if (capabilityIds.length === 0) return;
    for (const capabilityId of capabilityIds)
      leases.capabilityIds.delete(capabilityId);

    // Best effort: without the end, the leases expire after some minutes
    void this.#client.remoteControlProgram.endWatchLease
      .mutate(
        { consumer_id: leases.consumerId, capability_ids: capabilityIds },
        {
          context: KEEPALIVE_REQUEST_CONTEXT,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS),
        },
      )
      .catch(() => undefined);
  }

  /** The next renewal makes new leases */
  #replaceLeases(session: Session) {
    this.#endLeases(session.leases);
    session.leases = createWatchLeases();
  }

  /** Plans the removal of the values at the next end of the access */
  #planAccessEnd(session: Session) {
    window.clearTimeout(session.accessEndTimeout);
    if (session.isPaused) return;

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

  /** Also when the page comes back from the back-forward cache */
  #handleVisibilityChange = () => {
    const session = this.#session;
    if (!session) return;

    window.clearTimeout(session.pauseTimeout);
    if (!isPageVisible()) {
      session.pauseTimeout = window.setTimeout(() => {
        this.#pause(session);
      }, HIDDEN_TAB_PAUSE_DELAY_MILLISECONDS);
      return;
    }

    if (session.isPaused) this.#resume(session);
    // The browser can stop the timers of a hidden tab
    else this.#handleAccessEnd(session);
  };

  /** The page goes into the back-forward cache, or it closes */
  #handlePageHide = () => {
    if (this.#session) this.#pause(this.#session);
  };

  #handleStateDelivery(data: unknown) {
    const session = this.#session;
    if (!session || this.#isAccessRefused()) return;

    const result = stateDeliveryEventPayloadSchema.safeParse(data);
    if (!result.success) return;

    const { store, isSnapshotNecessary } = applyDeliveredCurrentStates(
      this.#state.store,
      result.data,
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
