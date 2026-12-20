import type { Logger } from "@sam-monorepo/application";
import { isInVisibleTimeRanges, type RateLimiter } from "@sam-monorepo/domain";
import type { StateDelivery } from "./delivery/index.js";
import { createThrottledLogger } from "./logger.js";
import type { RelayMetrics } from "./metrics.js";
import { createRateLimiter, type Rate } from "./rateLimits.js";
import type { StateViewers, ViewerLookup } from "./stateViewers.js";

/**
 * While the live lane of an owner is on, the relay service checks the viewers
 * at this interval. Thus an ended lease or grant stops the lane within seconds,
 * also when the app does not tell it.
 */
const DEMAND_CHECK_INTERVAL_MILLISECONDS = 2_000;

/**
 * The changes of the watch leases of one viewer. A page makes some of them at
 * once, for example one for the end of each lease. Above the rate, one run
 * follows later for all of them.
 */
const LEASE_CHANGE_RATE: Rate = { intervalMilliseconds: 1_000, burstSize: 3 };

/** Bounds the parallel lookups for a viewer who watches many owners */
const OWNERS_PER_BATCH = 5;

/** The errors can repeat with each check: 5 records at once, then 2 in each minute */
const ERROR_LOG_RATE: Rate = { intervalMilliseconds: 30_000, burstSize: 5 };

/** The connection of a runtime that can have a live lane */
export interface LiveLaneConnection {
  readonly canUseLiveLane: boolean;
  /** Tells the runtime a new interval. Null turns its live lane off. */
  readonly setLiveLaneInterval: (intervalMilliseconds: number | null) => void;
}

interface LiveLanesOptions {
  readonly viewers: StateViewers;
  readonly stateDelivery: StateDelivery;
  /** The open connections of the owner */
  readonly findConnections: (
    ownerCitizenId: string,
  ) => readonly LiveLaneConnection[];
  readonly getConnectedOwnerIds: () => readonly string[];
  readonly metrics: RelayMetrics;
  readonly log: Logger;
}

interface LeaseChanges {
  readonly rate: RateLimiter;
  isRunning: boolean;
  /** A change came after the start of the last run */
  isWaiting: boolean;
  /** The end of the wait for the rate */
  timer: ReturnType<typeof setTimeout> | null;
}

/** The smallest interval of the viewers with live access. Null without such a viewer. */
const getDemandedInterval = ({ viewers }: ViewerLookup, now: Date) => {
  const intervals = Array.from(viewers.values()).flatMap((stateViewers) =>
    stateViewers.flatMap(({ updateIntervalMilliseconds, visibleTimeRanges }) =>
      updateIntervalMilliseconds !== null &&
      isInVisibleTimeRanges(visibleTimeRanges, now)
        ? updateIntervalMilliseconds
        : [],
    ),
  );
  return intervals.length > 0 ? Math.min(...intervals) : null;
};

/**
 * Turns the live lanes of the connected owners on and off: a desktop companion
 * sends the live messages only while somebody watches its owner, at the
 * interval of the fastest viewer.
 */
export class LiveLanes {
  readonly #options: LiveLanesOptions;
  readonly #log: Logger;
  /** The check of the demand of each owner whose live lane is on */
  readonly #checkIntervals = new Map<string, ReturnType<typeof setInterval>>();
  /** The number of the last lookup that set the interval, by the owner */
  readonly #lookupNumbers = new Map<string, number>();
  /** By the viewer */
  readonly #leaseChanges = new Map<string, LeaseChanges>();
  #isClosed = false;

  constructor(options: LiveLanesOptions) {
    this.#options = options;
    this.#log = createThrottledLogger(options.log, ERROR_LOG_RATE);
  }

  /**
   * Sets the live lane of the owner to the demand of the viewers. Does not
   * throw: after a failed lookup, the lane stays as it is until the next
   * check.
   */
  async recalculate(ownerCitizenId: string) {
    const { viewers, findConnections } = this.#options;
    if (
      !findConnections(ownerCitizenId).some(
        ({ canUseLiveLane }) => canUseLiveLane,
      )
    ) {
      this.#stopLane(ownerCitizenId);
      return;
    }

    let lookup: ViewerLookup;
    try {
      lookup = await viewers.find(ownerCitizenId);
    } catch (error) {
      // No ids of citizens
      this.#log.error("Failed to find the viewers for the live lane", {
        error,
      });
      return;
    }
    // A lookup that started later can finish earlier
    if (
      this.#isClosed ||
      lookup.number < (this.#lookupNumbers.get(ownerCitizenId) ?? 0)
    )
      return;

    const connections = findConnections(ownerCitizenId).filter(
      ({ canUseLiveLane }) => canUseLiveLane,
    );
    // The last connection closed during the lookup
    if (connections.length === 0) return;

    this.#lookupNumbers.set(ownerCitizenId, lookup.number);
    const interval = getDemandedInterval(lookup, new Date());
    if (interval === null) this.#stopLane(ownerCitizenId);
    else this.#startLane(ownerCitizenId);
    for (const connection of connections)
      connection.setLiveLaneInterval(interval);
  }

  #startLane(ownerCitizenId: string) {
    if (this.#checkIntervals.has(ownerCitizenId)) return;

    this.#checkIntervals.set(
      ownerCitizenId,
      setInterval(() => {
        void this.recalculate(ownerCitizenId);
        void this.#options.stateDelivery.refresh(ownerCitizenId);
      }, DEMAND_CHECK_INTERVAL_MILLISECONDS),
    );
    this.#options.metrics.activeLiveLanes.add(1);
  }

  #stopLane(ownerCitizenId: string) {
    const checkInterval = this.#checkIntervals.get(ownerCitizenId);
    if (checkInterval === undefined) return;

    clearInterval(checkInterval);
    this.#checkIntervals.delete(ownerCitizenId);
    this.#options.metrics.activeLiveLanes.add(-1);
  }

  /** When the owner has no open connection any more */
  removeOwner(ownerCitizenId: string) {
    this.#stopLane(ownerCitizenId);
    this.#lookupNumbers.delete(ownerCitizenId);
  }

  /**
   * After the message of the app that the viewer has a new, a wider or an
   * ended watch lease (`signalWatchLeaseChange()`): sets the live lanes of the
   * owners, and sends the full states of the owners to the viewer, because a
   * new consumer does not have them. Does not throw and does not wait.
   */
  handleLeaseChange(viewerCitizenId: string) {
    if (this.#isClosed) return;

    let changes = this.#leaseChanges.get(viewerCitizenId);
    if (!changes) {
      changes = {
        rate: createRateLimiter(LEASE_CHANGE_RATE),
        isRunning: false,
        isWaiting: false,
        timer: null,
      };
      this.#leaseChanges.set(viewerCitizenId, changes);
    }

    changes.isWaiting = true;
    this.#runLeaseChanges(viewerCitizenId, changes);
  }

  #runLeaseChanges(viewerCitizenId: string, changes: LeaseChanges) {
    if (
      !changes.isWaiting ||
      changes.isRunning ||
      changes.timer !== null ||
      this.#isClosed
    )
      return;

    const now = Date.now();
    if (!changes.rate.tryTake(now)) {
      changes.timer = setTimeout(() => {
        changes.timer = null;
        this.#runLeaseChanges(viewerCitizenId, changes);
      }, changes.rate.getNextAllowedAt() - now);
      return;
    }

    changes.isWaiting = false;
    changes.isRunning = true;
    void this.#applyLeaseChange(viewerCitizenId)
      .catch((error: unknown) => {
        this.#log.error("Failed to apply a change of the watch leases", {
          error,
        });
      })
      .finally(() => {
        changes.isRunning = false;
        this.#runLeaseChanges(viewerCitizenId, changes);
      });
  }

  async #applyLeaseChange(viewerCitizenId: string) {
    const { viewers, stateDelivery, findConnections, getConnectedOwnerIds } =
      this.#options;
    const startedAt = Date.now();
    const ownerIds = await viewers.findOwnersOfViewer(
      viewerCitizenId,
      getConnectedOwnerIds(),
    );

    for (let start = 0; start < ownerIds.length; start += OWNERS_PER_BATCH)
      await Promise.all(
        ownerIds
          .slice(start, start + OWNERS_PER_BATCH)
          .map(async (ownerCitizenId) => {
            if (findConnections(ownerCitizenId).length === 0) return;

            // The full states need a lookup that knows the new lease. After an
            // error, the next calls start a new lookup, and log its error.
            await viewers
              .find(ownerCitizenId, startedAt)
              .catch(() => undefined);
            await Promise.all([
              this.recalculate(ownerCitizenId),
              stateDelivery.refresh(ownerCitizenId, viewerCitizenId),
            ]);
          }),
      );
  }

  /** Removes the viewers without a change in the last seconds */
  removeIdle(now: number) {
    for (const [viewerCitizenId, changes] of this.#leaseChanges)
      if (!changes.isRunning && !changes.isWaiting && changes.rate.isIdle(now))
        this.#leaseChanges.delete(viewerCitizenId);
  }

  close() {
    this.#isClosed = true;
    for (const ownerCitizenId of [...this.#checkIntervals.keys()])
      this.#stopLane(ownerCitizenId);
    for (const { timer } of this.#leaseChanges.values())
      if (timer !== null) clearTimeout(timer);
    this.#leaseChanges.clear();
  }
}
