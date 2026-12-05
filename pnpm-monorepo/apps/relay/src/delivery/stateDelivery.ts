import { SpanStatusCode } from "@opentelemetry/api";
import {
  findWatchingViewers,
  withSpan,
  type CitizenRealtimeEvent,
  type WatchingViewers,
} from "@sam-monorepo/application";
import {
  CitizenRealtimeChannel,
  isInVisibleTimeRanges,
  MAXIMUM_STATE_DELIVERY_EVENT_STATES,
  STATE_CAPABILITY_IDS,
  STATE_DELIVERY_EVENT_NAME,
  type CurrentState,
  type StateDeliveryEventPayload,
} from "@sam-monorepo/domain";
import { MILLISECONDS_PER_SECOND } from "../time.js";
import { STATE_PUBLICATION_SPAN_NAME } from "../traceSampler.js";
import {
  createStateDeliveryMetrics,
  DeliveryStage,
  DroppedDataReason,
} from "./deliveryMetrics.js";
import {
  getJsonByteLength,
  splitIntoEventBatches,
  type PreparedItem,
} from "./eventBatches.js";
import {
  getMaximumPayloadBytes,
  MAXIMUM_WAITING_MILLISECONDS,
  PUBLICATION_INTERVAL_MILLISECONDS,
  ViewerPublications,
  type DeliveryOptions,
} from "./viewerPublications.js";

/**
 * The state delivery reuses the viewers of an owner for this time after the
 * start of their lookup: the interval of the publications. An owner sends
 * approximately one upload each second, thus one lookup serves approximately
 * two uploads. A revoked grant or an ended watch lease stops the delivery a
 * maximum of this time plus `MAXIMUM_WAITING_MILLISECONDS` later (principle
 * 5). A new watch lease gets the states a maximum of this time later: the
 * consumer reads a snapshot, and the next state replaces a state that the
 * viewer did not get.
 */
export const VIEWER_REUSE_MILLISECONDS = PUBLICATION_INTERVAL_MILLISECONDS;

/** A lookup of the viewers of all states of one owner */
interface ViewerLookup {
  /** `Date.now()` at the start of the lookup */
  readonly startedAt: number;
  readonly viewers: Promise<WatchingViewers>;
}

export interface StateDeliveryInput {
  readonly ownerCitizenId: string;
  /**
   * The new current states of the owner (`states` of `publishGrpcFrames()`
   * and `publishWaitingStateValues()`)
   */
  readonly states: readonly CurrentState[];
}

export interface StateDelivery {
  /**
   * After the relay service accepted new values of an owner. Does not
   * throw and does not wait. Does nothing after the start of `close()`.
   */
  readonly deliver: (input: StateDeliveryInput) => void;
  /**
   * The controlled close: waits for the running access checks, sends the
   * waiting states, then stops the timers. Call it after the server stops
   * the uploads, and before the realtime client stops.
   */
  readonly close: () => Promise<void>;
}

/** A state in the queue of one viewer */
interface WaitingState {
  readonly state: CurrentState;
  /** The time of the call of `deliver` (`Date.now()`) */
  readonly acceptedAt: number;
}

/**
 * The newest waiting state of each owner and capability of one viewer. A
 * viewer watches a limited number of owners (`MAXIMUM_WATCHED_OWNERS` in
 * each lease), and each state replaces the older state of its owner and
 * capability. Thus the queues need no limit of their own.
 */
interface ViewerQueue {
  readonly waitingStates: Map<string, WaitingState>;
}

const getStateKey = (state: CurrentState) =>
  JSON.stringify([state.owner_id, state.capability_id]);

const EMPTY_PAYLOAD_BYTES = getJsonByteLength({
  states: [],
} satisfies StateDeliveryEventPayload);

/** Keeps the waiting state when it has the same or a newer observation */
const putNewestState = (queue: ViewerQueue, waitingState: WaitingState) => {
  const key = getStateKey(waitingState.state);
  const waiting = queue.waitingStates.get(key);
  if (
    waiting &&
    Date.parse(waiting.state.observed_at) >
      Date.parse(waitingState.state.observed_at)
  )
    return;

  queue.waitingStates.set(key, waitingState);
};

/**
 * The realtime delivery of the new current states to the watching viewers
 * (see "Delivery to the consumers" of
 * `docs/remote-control-program/README.md`). Each `deliver` checks the access
 * with one lookup for all states of the owner (`findWatchingViewers`), or
 * reuses a lookup of the owner that started less than
 * `VIEWER_REUSE_MILLISECONDS` before. It puts the visible states into the
 * queue of each viewer. The queue keeps only the
 * newest state of each owner and capability. A viewer gets a maximum of one
 * publication in the interval (`ViewerPublications`). A publication sends
 * one or more events of `STATE_DELIVERY_EVENT_NAME` to the private channel of
 * the Remote Control Program of the viewer, each below the size limit and
 * `MAXIMUM_STATE_DELIVERY_EVENT_STATES`.
 *
 * The state is in memory. A dropped state does not come back: the runtime
 * sends each state again after `maximumUploadIntervalMilliseconds`, and the
 * consumer client reads the snapshot again after a reconnect of the
 * realtime service.
 */
export const createStateDelivery = ({
  context,
  maximumEventPayloadBytes,
  findWatchingViewers: findViewers = findWatchingViewers,
}: DeliveryOptions): StateDelivery => {
  const { realtime } = context;
  if (realtime === null) {
    context.log.warn(
      "The realtime server is not configured. The relay service delivers no states in realtime.",
    );
    return { deliver: () => undefined, close: async () => undefined };
  }

  const metrics = createStateDeliveryMetrics();
  const maximumPayloadBytes = getMaximumPayloadBytes(maximumEventPayloadBytes);
  /** The lookups of the last `VIEWER_REUSE_MILLISECONDS`, by the owner */
  const viewerLookups = new Map<string, ViewerLookup>();

  const findViewersOfStates = (ownerCitizenId: string) => {
    const now = Date.now();
    for (const [lookupOwnerCitizenId, lookup] of viewerLookups)
      if (now - lookup.startedAt >= VIEWER_REUSE_MILLISECONDS)
        viewerLookups.delete(lookupOwnerCitizenId);

    const reusableLookup = viewerLookups.get(ownerCitizenId);
    if (reusableLookup) return reusableLookup.viewers;

    // All states in one lookup, thus each upload of the owner can reuse it
    const lookup: ViewerLookup = {
      startedAt: now,
      viewers: findViewers(context, {
        ownerCitizenId,
        capabilityIds: STATE_CAPABILITY_IDS,
      }),
    };
    viewerLookups.set(ownerCitizenId, lookup);
    // The next upload looks up the viewers again. Each `collect` that waits for the lookup handles the error.
    lookup.viewers.catch(() => {
      if (viewerLookups.get(ownerCitizenId) === lookup)
        viewerLookups.delete(ownerCitizenId);
    });
    return lookup.viewers;
  };

  const recordPublication = (
    batches: readonly (readonly PreparedItem<WaitingState, CurrentState>[])[],
  ) => {
    const now = Date.now();
    for (const batch of batches) {
      const oldestAcceptedAt = Math.min(
        ...batch.map(({ waiting }) => waiting.acceptedAt),
      );
      metrics.delay.record((now - oldestAcceptedAt) / MILLISECONDS_PER_SECOND);
      metrics.delivered.add(batch.length);
    }
    metrics.deliveredEvents.add(batches.length);
  };

  const publish = (viewerCitizenId: string, queue: ViewerQueue) =>
    withSpan(context, STATE_PUBLICATION_SPAN_NAME, async (span) => {
      const now = Date.now();
      const takenStates = Array.from(queue.waitingStates.values());
      queue.waitingStates.clear();

      const freshStates = takenStates.filter(
        ({ acceptedAt }) => now - acceptedAt <= MAXIMUM_WAITING_MILLISECONDS,
      );
      const expiredStateCount = takenStates.length - freshStates.length;
      if (expiredStateCount > 0)
        metrics.dropped.add(expiredStateCount, {
          reason: DroppedDataReason.Expired,
        });

      const { batches, tooLargeItems } = splitIntoEventBatches(freshStates, {
        toDelivered: ({ state }) => state,
        emptyPayloadBytes: EMPTY_PAYLOAD_BYTES,
        maximumItemsPerEvent: MAXIMUM_STATE_DELIVERY_EVENT_STATES,
        maximumPayloadBytes,
      });
      if (tooLargeItems.length > 0)
        metrics.dropped.add(tooLargeItems.length, {
          reason: DroppedDataReason.TooLarge,
        });
      if (batches.length === 0) return;

      const events = batches.map((batch): CitizenRealtimeEvent => ({
        channel: CitizenRealtimeChannel.RemoteControlProgram,
        citizenId: viewerCitizenId,
        name: STATE_DELIVERY_EVENT_NAME,
        data: {
          states: batch.map(({ delivered }) => delivered),
        } satisfies StateDeliveryEventPayload,
      }));
      const sentStateCount = batches.reduce(
        (count, batch) => count + batch.length,
        0,
      );
      span.setAttributes({
        "remote_control_program.event_count": events.length,
        "remote_control_program.state_count": sentStateCount,
      });

      try {
        await realtime.publishToCitizens(events);
        recordPublication(batches);
      } catch (error) {
        span.setStatus({ code: SpanStatusCode.ERROR });
        metrics.errors.add(1, { stage: DeliveryStage.Publication });
        // No ids of citizens and no values. The errors of the realtime port contain only the URL, the status and the answer of the server.
        context.log.error("Failed to publish states to a viewer", {
          eventCount: events.length,
          stateCount: sentStateCount,
          error,
        });

        if (publications.isClosing) {
          metrics.dropped.add(sentStateCount, {
            reason: DroppedDataReason.Closed,
          });
          return;
        }

        // The next publication sends them again, except a state that a newer state of the same owner and capability replaced in the meantime
        for (const batch of batches)
          for (const { waiting } of batch) putNewestState(queue, waiting);
      }
    });

  const collect = async (
    { ownerCitizenId, states }: StateDeliveryInput,
    acceptedAt: number,
    getQueue: (viewerCitizenId: string) => ViewerQueue,
  ) => {
    const viewersByCapabilityId = await findViewersOfStates(ownerCitizenId);

    const changedViewerCitizenIds = new Set<string>();
    for (const state of states) {
      const viewers = viewersByCapabilityId.get(state.capability_id) ?? [];
      for (const { viewerCitizenId, visibleTimeRanges } of viewers) {
        if (
          !isInVisibleTimeRanges(visibleTimeRanges, new Date(state.observed_at))
        )
          continue;

        putNewestState(getQueue(viewerCitizenId), { state, acceptedAt });
        changedViewerCitizenIds.add(viewerCitizenId);
      }
    }

    return changedViewerCitizenIds;
  };

  const publications = new ViewerPublications<StateDeliveryInput, ViewerQueue>({
    createQueue: () => ({ waitingStates: new Map() }),
    collect,
    publish,
    hasWaitingData: (queue) => queue.waitingStates.size > 0,
    canRemove: () => true,
    onCollectionError: (error, input) => {
      metrics.errors.add(1, { stage: DeliveryStage.Collection });
      // No ids of citizens and no values
      context.log.error("Failed to collect new states for the viewers", {
        capabilityIds: input.states.map((state) => state.capability_id),
        error,
      });
    },
    onPublicationError: (error) => {
      metrics.errors.add(1, { stage: DeliveryStage.Publication });
      context.log.error("Failed to flush the states of a viewer", {
        error,
      });
    },
  });

  return {
    deliver: (input) => {
      if (input.states.length > 0) publications.deliver(input);
    },
    close: () => publications.close(),
  };
};
