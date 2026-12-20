import { context as otelContext, ROOT_CONTEXT } from "@opentelemetry/api";
import type {
  ApplicationContext,
  CitizenRealtimeEvent,
} from "@sam-monorepo/application";
import {
  CitizenRealtimeChannel,
  createCurrentStateChange,
  FULL_STATE_INTERVAL_MILLISECONDS,
  isInVisibleTimeRanges,
  MAXIMUM_STATE_DELIVERY_EVENT_STATES,
  STATE_DELIVERY_EVENT_NAME,
  type CurrentState,
  type CurrentStateChange,
  type StateCapabilityId,
  type StateDeliveryEventPayload,
} from "@sam-monorepo/domain";
import { createThrottledLogger } from "../logger.js";
import type { Rate } from "../rateLimits.js";
import type { StateViewers, ViewerLookup } from "../stateViewers.js";
import { MILLISECONDS_PER_SECOND } from "../time.js";
import {
  createStateDeliveryMetrics,
  DeliveredStateForm,
  DeliveryStage,
  DroppedDataReason,
} from "./deliveryMetrics.js";
import {
  getJsonByteLength,
  splitIntoEventBatches,
  type PreparedItem,
} from "./eventBatches.js";
import { getMaximumPayloadBytes } from "./viewerPublications.js";

/**
 * The interval of a viewer whose watch leases have no interval, and the pause
 * after a failed publication
 */
export const DEFAULT_PUBLICATION_INTERVAL_MILLISECONDS = 2_000;

/**
 * A publication needs an access check that is not older. It covers the reuse
 * of a lookup (`VIEWER_REUSE_MILLISECONDS`) and the wait for the end of the
 * interval. Thus a revoked grant stops the states within seconds (principle 5).
 */
const MAXIMUM_ACCESS_CHECK_AGE_MILLISECONDS = 5_000;

/** The errors can repeat with each publication: 5 records at once, then 2 in each minute */
const ERROR_LOG_RATE: Rate = { intervalMilliseconds: 30_000, burstSize: 5 };

export interface StateDeliveryInput {
  readonly ownerCitizenId: string;
  /** The newest current states of the owner, from one of the two lanes */
  readonly states: readonly CurrentState[];
  /**
   * The observation of the newest frame of a live message, for the metric of
   * its delay. Null for the history lane.
   */
  readonly newestFrameAt: Date | null;
}

export interface StateDelivery {
  /**
   * After the relay service got new states of an owner. Does not throw and
   * does not wait. Does nothing after the start of `close()`.
   */
  readonly deliver: (input: StateDeliveryInput) => void;
  /**
   * Checks the viewers of the owner again. Does not throw.
   *
   * @param fullStatesViewerId A viewer with a new watch lease. The viewer gets
   * all states of the owner at once, also when an other consumer of the viewer
   * has them already. Call it after a lookup that knows the new lease.
   */
  readonly refresh: (
    ownerCitizenId: string,
    fullStatesViewerId?: string,
  ) => Promise<void>;
  /** When the owner has no connection any more. The waiting states still go out. */
  readonly removeOwner: (ownerCitizenId: string) => void;
  /**
   * The controlled close: waits for the running access checks, sends the
   * waiting states, then stops the timers. Call it after the server stops
   * the uploads, and before the realtime client stops.
   */
  readonly close: () => Promise<void>;
}

/** A state with the time when the relay service got it (`Date.now()`) */
interface AcceptedState {
  readonly state: CurrentState;
  readonly acceptedAt: number;
}

/** The memory of one connected owner */
interface OwnerMemory {
  readonly newestStates: Map<StateCapabilityId, AcceptedState>;
  newestFrameAt: number | null;
  /** The number of the last applied lookup */
  lookupNumber: number;
  viewerIds: ReadonlySet<string>;
}

/** The last states of one capability that a viewer got */
interface SentStates {
  /** The state of the viewer: the base of the next change */
  readonly last: CurrentState;
  readonly lastFull: CurrentState;
  readonly lastFullAt: number;
}

/** What one viewer gets from one owner */
interface WatchedOwner {
  intervalMilliseconds: number;
  /** False: a consumer of the viewer does not know the changes */
  canGetChanges: boolean;
  /** The start of the lookup that gave the access */
  accessCheckedAt: number;
  lastSentAt: number;
  newestFrameAt: number | null;
  /** The newest states that the viewer can read */
  readonly visibleStates: Map<StateCapabilityId, AcceptedState>;
  readonly sentStates: Map<StateCapabilityId, SentStates>;
}

interface ViewerSlot {
  readonly owners: Map<string, WatchedOwner>;
  /** No publication before this time: the interval of the viewer, or the pause after a failure */
  nextPublicationAt: number;
  timer: ReturnType<typeof setTimeout> | null;
  /** The running publication. It does not reject. */
  publication: Promise<void> | null;
}

/** A state or a change that goes to a viewer */
interface DeliveryItem {
  readonly ownerCitizenId: string;
  readonly owner: WatchedOwner;
  readonly accepted: AcceptedState;
  /** Null: the full state */
  readonly change: CurrentStateChange | null;
  /** Only confirms a state that the viewer has, thus it has no delay */
  readonly isConfirmation: boolean;
}

const EMPTY_PAYLOAD_BYTES = getJsonByteLength({
  states: [],
  changes: [],
} satisfies StateDeliveryEventPayload);

/** Many viewers can have the same base, for example the viewers of a lineup */
const createSharedChanges = () => {
  const changesByBase = new WeakMap<
    CurrentState,
    WeakMap<CurrentState, { readonly change: CurrentStateChange | null }>
  >();

  return (base: CurrentState, next: CurrentState) => {
    let changes = changesByBase.get(base);
    if (!changes) {
      changes = new WeakMap();
      changesByBase.set(base, changes);
    }

    let entry = changes.get(next);
    if (!entry) {
      entry = { change: createCurrentStateChange(base, next) };
      changes.set(next, entry);
    }
    return entry.change;
  };
};

const isEmptyChange = ({ changes }: CurrentStateChange) =>
  Object.keys(changes).length === 0;

/**
 * The realtime delivery of the newest current states to the watching viewers
 * (see "Delivery to the consumers" of
 * `docs/architecture/remote-control-program/README.md`). It keeps the newest
 * states of each connected owner, and the last states that each viewer got.
 *
 * - The access: each `deliver` applies the viewers of the owner
 *   (`StateViewers`, which reuses a lookup for a short time).
 * - The timing: the first states of a quiet viewer go out at once, the next
 *   states at the end of the interval of the viewer for the owner
 *   (`WatchingViewer.updateIntervalMilliseconds`). One publication collects
 *   the states of all owners of the viewer.
 * - The content: the full state to a new viewer, after a new access, after a
 *   new watch lease, after a failed publication, and each
 *   `FULL_STATE_INTERVAL_MILLISECONDS`. Between them, only the changed fields.
 *   A state without a change waits for the next full state, which also
 *   tells the viewer the new `received_at`. The stale time of the states is
 *   much longer.
 *
 * A publication sends one or more events of `STATE_DELIVERY_EVENT_NAME` to the
 * private channel of the Remote Control Program of the viewer, each below the
 * size limit and `MAXIMUM_STATE_DELIVERY_EVENT_STATES`. It runs some times
 * each second for each viewer, thus it records no trace span.
 */
export const createStateDelivery = ({
  context,
  viewers: stateViewers,
  maximumEventPayloadBytes,
}: {
  readonly context: ApplicationContext;
  readonly viewers: StateViewers;
  /** See `DeliveryOptions` */
  readonly maximumEventPayloadBytes: number;
}): StateDelivery => {
  const { realtime } = context;
  if (realtime === null) {
    context.log.warn(
      "The realtime server is not configured. The relay service delivers no states in realtime.",
    );
    return {
      deliver: () => undefined,
      refresh: async () => undefined,
      removeOwner: () => undefined,
      close: async () => undefined,
    };
  }

  const metrics = createStateDeliveryMetrics();
  const log = createThrottledLogger(context.log, ERROR_LOG_RATE);
  const maximumPayloadBytes = getMaximumPayloadBytes(maximumEventPayloadBytes);
  const getChange = createSharedChanges();
  const owners = new Map<string, OwnerMemory>();
  const slots = new Map<string, ViewerSlot>();
  const pendingRefreshes = new Set<Promise<void>>();
  let isClosing = false;
  let closing: Promise<void> | undefined;

  /** False after the last lookup without the viewer, and after the last connection of the owner */
  const isViewer = (ownerCitizenId: string, viewerCitizenId: string) =>
    owners.get(ownerCitizenId)?.viewerIds.has(viewerCitizenId) ?? false;

  /** Null when the viewer has the state, or gets it with the next full state */
  const createItem = (
    ownerCitizenId: string,
    owner: WatchedOwner,
    accepted: AcceptedState,
    now: number,
  ): DeliveryItem | null => {
    const { state } = accepted;
    const sent = owner.sentStates.get(state.capability_id);
    const item = { ownerCitizenId, owner, accepted };
    if (!sent) return { ...item, change: null, isConfirmation: false };
    if (sent.lastFull === state) return null;

    const isChangeSent = sent.last === state;
    const change = isChangeSent ? null : getChange(sent.last, state);
    const isUnchanged =
      isChangeSent || (change !== null && isEmptyChange(change));
    if (now - sent.lastFullAt >= FULL_STATE_INTERVAL_MILLISECONDS)
      return { ...item, change: null, isConfirmation: isUnchanged };
    if (isUnchanged) return null;

    return {
      ...item,
      change: owner.canGetChanges ? change : null,
      isConfirmation: false,
    };
  };

  /** The time of the next publication of the states of the owner. Null when the viewer has them all. */
  const getNextSendAt = (
    ownerCitizenId: string,
    owner: WatchedOwner,
    now: number,
  ) => {
    let nextSendAt: number | null = null;
    const intervalEnd = owner.lastSentAt + owner.intervalMilliseconds;

    for (const [capabilityId, accepted] of owner.visibleStates) {
      const sent = owner.sentStates.get(capabilityId);
      if (sent?.lastFull === accepted.state) continue;

      const sendAt =
        sent && createItem(ownerCitizenId, owner, accepted, now) === null
          ? Math.max(
              intervalEnd,
              sent.lastFullAt + FULL_STATE_INTERVAL_MILLISECONDS,
            )
          : intervalEnd;
      nextSendAt = Math.min(nextSendAt ?? sendAt, sendAt);
    }

    return nextSendAt;
  };

  /** Plans the next publication of the viewer, or removes a viewer without an owner */
  const schedule = (viewerCitizenId: string, slot: ViewerSlot) => {
    if (slot.publication || isClosing || slots.get(viewerCitizenId) !== slot)
      return;
    if (slot.timer) clearTimeout(slot.timer);
    slot.timer = null;

    const now = Date.now();
    let nextSendAt: number | null = null;
    for (const [ownerCitizenId, owner] of slot.owners) {
      const ownerNextSendAt = getNextSendAt(ownerCitizenId, owner, now);
      if (ownerNextSendAt !== null)
        nextSendAt = Math.min(nextSendAt ?? ownerNextSendAt, ownerNextSendAt);
      // The waiting states of a disconnected owner are out
      else if (!isViewer(ownerCitizenId, viewerCitizenId))
        slot.owners.delete(ownerCitizenId);
    }
    if (slot.owners.size === 0) {
      slots.delete(viewerCitizenId);
      return;
    }
    if (nextSendAt === null) return;

    const waitMilliseconds = Math.max(nextSendAt, slot.nextPublicationAt) - now;
    if (waitMilliseconds <= 0) startPublication(viewerCitizenId, slot);
    else
      slot.timer = setTimeout(() => {
        slot.timer = null;
        schedule(viewerCitizenId, slot);
      }, waitMilliseconds);
  };

  /** The items of the owners whose interval ended. At the close, of all owners. */
  const takeItems = (
    viewerCitizenId: string,
    slot: ViewerSlot,
    now: number,
  ) => {
    const items: DeliveryItem[] = [];
    for (const [ownerCitizenId, owner] of slot.owners) {
      const isIntervalOver =
        now - owner.lastSentAt >= owner.intervalMilliseconds;
      if (!isIntervalOver && !isClosing) continue;

      const ownerItems = Array.from(owner.visibleStates.values(), (accepted) =>
        createItem(ownerCitizenId, owner, accepted, now),
      ).filter((item) => item !== null);
      if (ownerItems.length === 0) continue;

      if (now - owner.accessCheckedAt > MAXIMUM_ACCESS_CHECK_AGE_MILLISECONDS) {
        // The states go out after the new check, or stay out without an access. The pause bounds the checks while the database fails.
        owner.lastSentAt =
          now +
          DEFAULT_PUBLICATION_INTERVAL_MILLISECONDS -
          owner.intervalMilliseconds;
        if (isViewer(ownerCitizenId, viewerCitizenId))
          startRefresh(ownerCitizenId);
        else slot.owners.delete(ownerCitizenId);
        continue;
      }

      owner.lastSentAt = now;
      items.push(...ownerItems);
    }

    return items;
  };

  const setSent = (
    { owner, accepted: { state }, change }: DeliveryItem,
    now: number,
  ) => {
    const sent = owner.sentStates.get(state.capability_id);
    owner.sentStates.set(
      state.capability_id,
      change === null || !sent
        ? { last: state, lastFull: state, lastFullAt: now }
        : { ...sent, last: state },
    );
  };

  const recordPublication = (
    batches: readonly (readonly PreparedItem<DeliveryItem, unknown>[])[],
  ) => {
    const now = Date.now();
    for (const batch of batches) {
      const acceptedTimes = batch.flatMap(({ waiting }) =>
        waiting.isConfirmation ? [] : waiting.accepted.acceptedAt,
      );
      if (acceptedTimes.length > 0)
        metrics.delay.record(
          (now - Math.min(...acceptedTimes)) / MILLISECONDS_PER_SECOND,
        );

      const changeCount = batch.filter(
        ({ waiting }) => waiting.change !== null,
      ).length;
      for (const [form, count] of [
        [DeliveredStateForm.Change, changeCount],
        [DeliveredStateForm.Full, batch.length - changeCount],
      ] as const)
        if (count > 0) metrics.delivered.add(count, { form });
    }
    metrics.deliveredEvents.add(batches.length);

    const liveOwners = new Set(
      batches.flatMap((batch) =>
        batch.flatMap(({ waiting }) =>
          waiting.isConfirmation ? [] : waiting.owner,
        ),
      ),
    );
    for (const { newestFrameAt } of liveOwners)
      if (newestFrameAt !== null)
        metrics.liveDelay.record(
          Math.max(0, now - newestFrameAt) / MILLISECONDS_PER_SECOND,
        );
  };

  const publish = async (viewerCitizenId: string, slot: ViewerSlot) => {
    const now = Date.now();
    const items = takeItems(viewerCitizenId, slot, now);
    const { batches, tooLargeItems } = splitIntoEventBatches(items, {
      toDelivered: ({ accepted, change }) => change ?? accepted.state,
      emptyPayloadBytes: EMPTY_PAYLOAD_BYTES,
      maximumItemsPerEvent: MAXIMUM_STATE_DELIVERY_EVENT_STATES,
      maximumPayloadBytes,
    });
    if (tooLargeItems.length > 0)
      metrics.dropped.add(tooLargeItems.length, {
        reason: DroppedDataReason.TooLarge,
      });
    for (const item of items) setSent(item, now);
    if (batches.length === 0) return;

    slot.nextPublicationAt =
      now +
      Math.min(
        ...Array.from(
          slot.owners.values(),
          ({ intervalMilliseconds }) => intervalMilliseconds,
        ),
      );
    const events = batches.map((batch): CitizenRealtimeEvent => ({
      channel: CitizenRealtimeChannel.RemoteControlProgram,
      citizenId: viewerCitizenId,
      name: STATE_DELIVERY_EVENT_NAME,
      data: {
        states: batch.flatMap(({ waiting }) =>
          waiting.change === null ? waiting.accepted.state : [],
        ),
        changes: batch.flatMap(({ waiting }) => waiting.change ?? []),
      } satisfies StateDeliveryEventPayload,
    }));

    try {
      await realtime.publishToCitizens(events);
      recordPublication(batches);
    } catch (error) {
      metrics.errors.add(1, { stage: DeliveryStage.Publication });
      const stateCount = batches.reduce(
        (count, batch) => count + batch.length,
        0,
      );
      // No ids of citizens and no values. The errors of the realtime port contain only the URL, the status and the answer of the server.
      log.error("Failed to publish states to a viewer", {
        eventCount: events.length,
        stateCount,
        error,
      });

      if (isClosing) {
        metrics.dropped.add(stateCount, { reason: DroppedDataReason.Closed });
        return;
      }

      // Nobody knows which events arrived, thus the next publication sends the full states
      for (const { owner, accepted } of items)
        owner.sentStates.delete(accepted.state.capability_id);
      slot.nextPublicationAt =
        Date.now() + DEFAULT_PUBLICATION_INTERVAL_MILLISECONDS;
    }
  };

  /** The timers after a publication must not stay in the trace of the upload that started it */
  const startPublication = (viewerCitizenId: string, slot: ViewerSlot) => {
    otelContext.with(ROOT_CONTEXT, () => {
      slot.publication = publish(viewerCitizenId, slot)
        .catch((error: unknown) => {
          metrics.errors.add(1, { stage: DeliveryStage.Publication });
          log.error("Failed to prepare the states of a viewer", { error });
          slot.nextPublicationAt =
            Date.now() + DEFAULT_PUBLICATION_INTERVAL_MILLISECONDS;
        })
        .finally(() => {
          slot.publication = null;
          schedule(viewerCitizenId, slot);
        });
    });
  };

  const getSlot = (viewerCitizenId: string) => {
    let slot = slots.get(viewerCitizenId);
    if (!slot) {
      slot = {
        owners: new Map(),
        nextPublicationAt: 0,
        timer: null,
        publication: null,
      };
      slots.set(viewerCitizenId, slot);
    }

    return slot;
  };

  const getWatchedOwner = (slot: ViewerSlot, ownerCitizenId: string) => {
    let watchedOwner = slot.owners.get(ownerCitizenId);
    if (!watchedOwner) {
      watchedOwner = {
        intervalMilliseconds: DEFAULT_PUBLICATION_INTERVAL_MILLISECONDS,
        canGetChanges: false,
        accessCheckedAt: 0,
        lastSentAt: 0,
        newestFrameAt: null,
        visibleStates: new Map(),
        sentStates: new Map(),
      };
      slot.owners.set(ownerCitizenId, watchedOwner);
    }

    return watchedOwner;
  };

  /** Gives each viewer of the lookup the newest states that the viewer can read */
  const applyLookup = (
    ownerCitizenId: string,
    owner: OwnerMemory,
    { number, startedAt, viewers: viewersByCapabilityId }: ViewerLookup,
  ) => {
    // A lookup that started later can finish earlier
    if (number < owner.lookupNumber) return;
    owner.lookupNumber = number;

    const viewerAccesses = Map.groupBy(
      Array.from(viewersByCapabilityId).flatMap(([capabilityId, viewers]) =>
        viewers.map((viewer) => ({ capabilityId, viewer })),
      ),
      ({ viewer }) => viewer.viewerCitizenId,
    );
    for (const viewerCitizenId of owner.viewerIds)
      if (!viewerAccesses.has(viewerCitizenId)) {
        const slot = slots.get(viewerCitizenId);
        slot?.owners.delete(ownerCitizenId);
        if (slot) schedule(viewerCitizenId, slot);
      }
    owner.viewerIds = new Set(viewerAccesses.keys());

    for (const [viewerCitizenId, accesses] of viewerAccesses) {
      const slot = getSlot(viewerCitizenId);
      const watchedOwner = getWatchedOwner(slot, ownerCitizenId);
      const intervals = accesses.flatMap(
        ({ viewer }) => viewer.updateIntervalMilliseconds ?? [],
      );
      watchedOwner.intervalMilliseconds =
        intervals.length > 0
          ? Math.min(...intervals)
          : DEFAULT_PUBLICATION_INTERVAL_MILLISECONDS;
      watchedOwner.canGetChanges = !accesses.some(
        ({ viewer }) => viewer.hasLeaseWithoutInterval,
      );
      watchedOwner.accessCheckedAt = startedAt;
      watchedOwner.newestFrameAt = owner.newestFrameAt;

      // Also states from before a reconnect of the owner, which `newestStates` does not have
      for (const states of [
        watchedOwner.visibleStates,
        watchedOwner.sentStates,
      ])
        for (const capabilityId of states.keys())
          if (!accesses.some((access) => access.capabilityId === capabilityId))
            states.delete(capabilityId);

      for (const [capabilityId, accepted] of owner.newestStates) {
        const access = accesses.find(
          (viewerAccess) => viewerAccess.capabilityId === capabilityId,
        );
        if (
          access &&
          isInVisibleTimeRanges(
            access.viewer.visibleTimeRanges,
            new Date(accepted.state.observed_at),
          )
        )
          watchedOwner.visibleStates.set(capabilityId, accepted);
        else {
          watchedOwner.visibleStates.delete(capabilityId);
          watchedOwner.sentStates.delete(capabilityId);
        }
      }

      schedule(viewerCitizenId, slot);
    }
  };

  const refresh = async (
    ownerCitizenId: string,
    fullStatesViewerId?: string,
  ) => {
    if (!owners.has(ownerCitizenId)) return;

    try {
      const lookup = await stateViewers.find(ownerCitizenId);
      const owner = owners.get(ownerCitizenId);
      if (!owner) return;

      const slot =
        fullStatesViewerId === undefined
          ? undefined
          : slots.get(fullStatesViewerId);
      const watchedOwner = slot?.owners.get(ownerCitizenId);
      if (slot && watchedOwner) {
        watchedOwner.sentStates.clear();
        watchedOwner.lastSentAt = 0;
        slot.nextPublicationAt = 0;
      }
      applyLookup(ownerCitizenId, owner, lookup);
    } catch (error) {
      metrics.errors.add(1, { stage: DeliveryStage.Collection });
      // No ids of citizens and no values
      log.error("Failed to find the viewers of the states of an owner", {
        error,
      });
    }
  };

  const startRefresh = (ownerCitizenId: string) => {
    const pendingRefresh: Promise<void> = refresh(ownerCitizenId).finally(() =>
      pendingRefreshes.delete(pendingRefresh),
    );
    pendingRefreshes.add(pendingRefresh);
  };

  const closeDelivery = async () => {
    await Promise.all(pendingRefreshes);
    isClosing = true;

    for (const slot of slots.values()) {
      if (slot.timer) clearTimeout(slot.timer);
      slot.timer = null;
    }
    await Promise.all(Array.from(slots.values(), (slot) => slot.publication));

    for (const [viewerCitizenId, slot] of slots)
      startPublication(viewerCitizenId, slot);
    await Promise.all(Array.from(slots.values(), (slot) => slot.publication));

    slots.clear();
    owners.clear();
  };

  return {
    deliver: ({ ownerCitizenId, states, newestFrameAt }) => {
      if (closing || states.length === 0) return;

      let owner = owners.get(ownerCitizenId);
      if (!owner) {
        owner = {
          newestStates: new Map(),
          newestFrameAt: null,
          lookupNumber: 0,
          viewerIds: new Set(),
        };
        owners.set(ownerCitizenId, owner);
      }

      owner.newestFrameAt = newestFrameAt?.getTime() ?? null;
      const acceptedAt = Date.now();
      for (const state of states) {
        const newest = owner.newestStates.get(state.capability_id);
        // An owner can have two machines
        if (
          !newest ||
          Date.parse(state.observed_at) >= Date.parse(newest.state.observed_at)
        )
          owner.newestStates.set(state.capability_id, { state, acceptedAt });
      }

      startRefresh(ownerCitizenId);
    },
    refresh,
    removeOwner: (ownerCitizenId) => {
      const owner = owners.get(ownerCitizenId);
      owners.delete(ownerCitizenId);
      for (const viewerCitizenId of owner?.viewerIds ?? []) {
        const slot = slots.get(viewerCitizenId);
        if (slot) schedule(viewerCitizenId, slot);
      }
    },
    close: () => {
      closing ??= closeDelivery();
      return closing;
    },
  };
};
