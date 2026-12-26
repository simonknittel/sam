import {
  context as otelContext,
  ROOT_CONTEXT,
  SpanStatusCode,
} from "@opentelemetry/api";
import {
  findWatchingViewers,
  withSpan,
  type ApplicationContext,
  type CitizenRealtimeEvent,
  type FeedLogEntry,
  type FindWatchingViewersInput,
  type WatchingViewers,
} from "@sam-monorepo/application";
import {
  CapabilityId,
  CitizenRealtimeChannel,
  FEED_DELIVERY_EVENT_NAME,
  isInVisibleTimeRanges,
  MAXIMUM_FEED_DELIVERY_EVENT_ENTRIES,
  type FeedDeliveryEventPayload,
} from "@sam-monorepo/domain";
import { MILLISECONDS_PER_SECOND } from "../time.js";
import {
  createDeliveryMetrics,
  DeliveredData,
  DeliveryStage,
  DroppedDataReason,
} from "./deliveryMetrics.js";
import {
  getJsonByteLength,
  getMaximumPayloadBytes,
  splitIntoEventBatches,
  type PreparedItem,
} from "./eventBatches.js";

/**
 * A maximum of one publication to each viewer in this interval (see
 * "Channels" of `docs/architecture/remote-control-program/README.md`)
 */
const PUBLICATION_INTERVAL_MILLISECONDS = 2_000;

/**
 * The access check is at the acceptance of the entries. Entries that wait
 * longer, for example after failed publications, go away. Thus a revoked
 * grant stops the entries within seconds (principle 5).
 */
const MAXIMUM_WAITING_MILLISECONDS = 10_000;

/**
 * In the interval, one owner sends a maximum of approximately 7 batches of
 * 100 entries (one batch each second and the burst of
 * `RELAY_LIMITS.uploadBurstBatches`). The limit holds the bursts of some
 * owners at the same time, or the full rate of 10 owners. A viewer whose
 * publications fail does not keep more entries.
 */
const MAXIMUM_WAITING_ENTRIES_PER_VIEWER = 2_000;

/**
 * Bounds the memory of all queues. The viewers share the objects of the
 * entries. One entry needs a maximum of approximately 2.5 KB (1,000
 * characters of the raw line in UTF-16 and the other fields), thus the
 * queues need a maximum of approximately 25 MB.
 */
const MAXIMUM_WAITING_ENTRIES = 10_000;

/**
 * The largest value of `dropped_entry_count`. The size of the payload
 * without entries uses it, thus each count fits.
 */
const MAXIMUM_INT32 = 2_147_483_647;

export interface FeedEntryDeliveryInput {
  readonly ownerCitizenId: string;
  readonly capabilityId: CapabilityId;
  /** The new entries of the owner (`newEntries` of `appendFeedEntries`) */
  readonly entries: readonly FeedLogEntry[];
}

export interface FeedEntryDelivery {
  /**
   * After `appendFeedEntries` accepted new entries of an owner. Does not
   * throw and does not wait. Does nothing after the start of `close()`.
   */
  readonly deliver: (input: FeedEntryDeliveryInput) => void;
  /**
   * The controlled close: waits for the running access checks, sends the
   * waiting entries, then stops the timers. Call it after the server stops
   * the uploads, and before the realtime client stops.
   */
  readonly close: () => Promise<void>;
}

export interface FeedEntryDeliveryOptions {
  readonly context: ApplicationContext;
  /** See `getMaximumPayloadBytes()` */
  readonly maximumEventPayloadBytes: number;
  /** For the tests. The default is the use case `findWatchingViewers`. */
  readonly findWatchingViewers?: (
    context: ApplicationContext,
    input: FindWatchingViewersInput,
  ) => Promise<WatchingViewers>;
}

type DeliveredLogEntry = FeedDeliveryEventPayload["entries"][number];

/** An entry in the queue of one viewer */
interface WaitingEntry {
  readonly entry: FeedLogEntry;
  /** The time of the call of `deliver` (`Date.now()`) */
  readonly acceptedAt: number;
}

type PreparedEntry = PreparedItem<WaitingEntry, DeliveredLogEntry>;

/** The waiting entries of one viewer and the timing of its publications */
interface ViewerSlot {
  waitingEntries: WaitingEntry[];
  /**
   * The dropped entries that the next event tells the viewer. A slot with a
   * count stays until the next event, thus the number of slots has the
   * number of citizens as its limit.
   */
  droppedEntryCount: number;
  lastPublicationStartedAt: number;
  /** The end of the interval after the last publication */
  timer: ReturnType<typeof setTimeout> | null;
  /** The running publication. It does not reject. */
  publication: Promise<void> | null;
}

const toDeliveredLogEntry = ({ entry }: WaitingEntry): DeliveredLogEntry => ({
  id: entry.id,
  owner: { id: entry.owner.id, handle: entry.owner.handle },
  type: entry.type,
  raw_line: entry.rawLine,
  event_at: entry.eventAt.toISOString(),
  line_number: entry.lineNumber,
  hash: entry.hash,
  created_at: entry.createdAt.toISOString(),
  game_environment: entry.gameEnvironment,
  game_build: entry.gameBuild,
});

const EMPTY_PAYLOAD_BYTES = getJsonByteLength({
  capability_id: CapabilityId.LogEntries,
  entries: [],
  dropped_entry_count: MAXIMUM_INT32,
} satisfies FeedDeliveryEventPayload);

const compareWaitingEntries = (
  { entry: first }: WaitingEntry,
  { entry: second }: WaitingEntry,
) => {
  const timeDifference = first.createdAt.getTime() - second.createdAt.getTime();
  if (timeDifference !== 0) return timeDifference;
  if (first.id === second.id) return 0;
  return first.id < second.id ? -1 : 1;
};

/**
 * The realtime delivery of the new feed entries to the watching viewers (see
 * "Delivery to the consumers" of `docs/architecture/remote-control-program/README.md`). Each
 * `deliver` checks the access at once (`findWatchingViewers`) and puts the
 * visible entries into the slot of each viewer. Unlike the state delivery,
 * it reuses no lookup: a consumer registers its watch lease before it reads
 * the snapshot, and an old lookup without the new lease would lose the
 * entries of the time between them. A viewer gets a maximum of one
 * publication in `PUBLICATION_INTERVAL_MILLISECONDS`: the first entries of
 * a quiet viewer go out at once, the next entries at the end of the
 * interval. A publication sends one or more events of
 * `FEED_DELIVERY_EVENT_NAME` to the private channel of the Remote Control
 * Program of the viewer, each below the size limit.
 *
 * The state is in memory. The consumer client reads the changes since its
 * cursor after a reconnect of the realtime service and after an event with
 * dropped entries, thus a lost entry comes back.
 */
export const createFeedEntryDelivery = ({
  context,
  maximumEventPayloadBytes,
  findWatchingViewers: findViewers = findWatchingViewers,
}: FeedEntryDeliveryOptions): FeedEntryDelivery => {
  const { realtime } = context;
  if (realtime === null) {
    context.log.warn(
      "The realtime server is not configured. The relay service delivers no feed entries in realtime.",
    );
    return { deliver: () => undefined, close: async () => undefined };
  }

  const metrics = createDeliveryMetrics(DeliveredData.LogEntries);
  const maximumPayloadBytes = getMaximumPayloadBytes(maximumEventPayloadBytes);
  const slots = new Map<string, ViewerSlot>();
  const pendingCollections = new Set<Promise<void>>();
  let waitingEntryCount = 0;
  let isClosing = false;
  let closing: Promise<void> | undefined;

  const dropOldestEntries = (
    slot: ViewerSlot,
    count: number,
    reason: DroppedDataReason,
  ) => {
    slot.waitingEntries.splice(0, count);
    waitingEntryCount -= count;
    slot.droppedEntryCount += count;
    metrics.dropped.add(count, { reason });
  };

  /** Call it after each addition to the waiting entries of the slot */
  const applyViewerLimit = (slot: ViewerSlot) => {
    const viewerExcess =
      slot.waitingEntries.length - MAXIMUM_WAITING_ENTRIES_PER_VIEWER;
    if (viewerExcess > 0)
      dropOldestEntries(slot, viewerExcess, DroppedDataReason.ViewerLimit);
  };

  /** Drops the oldest entries of the largest slots */
  const applyTotalLimit = () => {
    while (waitingEntryCount > MAXIMUM_WAITING_ENTRIES) {
      let largestSlot: ViewerSlot | null = null;
      for (const slot of slots.values())
        if (
          !largestSlot ||
          slot.waitingEntries.length > largestSlot.waitingEntries.length
        )
          largestSlot = slot;
      if (!largestSlot) return;

      dropOldestEntries(
        largestSlot,
        Math.min(
          waitingEntryCount - MAXIMUM_WAITING_ENTRIES,
          largestSlot.waitingEntries.length,
        ),
        DroppedDataReason.TotalLimit,
      );
    }
  };

  const recordPublication = (
    batches: readonly (readonly PreparedEntry[])[],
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

  const publish = (viewerCitizenId: string, slot: ViewerSlot) =>
    withSpan(context, "flushFeedEntryDelivery", async (span) => {
      const now = Date.now();

      // The order of the changes of `readFeedEntries`. The uploads of parallel runtimes and the entries of a failed publication can come in a different order.
      const takenEntries = slot.waitingEntries.sort(compareWaitingEntries);
      slot.waitingEntries = [];
      waitingEntryCount -= takenEntries.length;

      const freshEntries = takenEntries.filter(
        ({ acceptedAt }) => now - acceptedAt <= MAXIMUM_WAITING_MILLISECONDS,
      );
      const expiredEntryCount = takenEntries.length - freshEntries.length;
      if (expiredEntryCount > 0) {
        slot.droppedEntryCount += expiredEntryCount;
        metrics.dropped.add(expiredEntryCount, {
          reason: DroppedDataReason.Expired,
        });
      }

      const { batches, tooLargeItems } = splitIntoEventBatches(freshEntries, {
        toDelivered: toDeliveredLogEntry,
        emptyPayloadBytes: EMPTY_PAYLOAD_BYTES,
        maximumItemsPerEvent: MAXIMUM_FEED_DELIVERY_EVENT_ENTRIES,
        maximumPayloadBytes,
      });
      if (tooLargeItems.length > 0) {
        slot.droppedEntryCount += tooLargeItems.length;
        metrics.dropped.add(tooLargeItems.length, {
          reason: DroppedDataReason.TooLarge,
        });
      }

      const [firstBatch] = batches;
      if (!firstBatch) return;

      const droppedEntryCount = slot.droppedEntryCount;
      slot.droppedEntryCount = 0;

      const events = batches.map((batch, index): CitizenRealtimeEvent => ({
        channel: CitizenRealtimeChannel.RemoteControlProgram,
        citizenId: viewerCitizenId,
        name: FEED_DELIVERY_EVENT_NAME,
        data: {
          // `log_entries` is the only feed, and `FeedLogEntry` is its entry
          capability_id: CapabilityId.LogEntries,
          entries: batch.map(({ delivered }) => delivered),
          dropped_entry_count: index === 0 ? droppedEntryCount : 0,
        } satisfies FeedDeliveryEventPayload,
      }));
      const sentEntryCount = batches.reduce(
        (count, batch) => count + batch.length,
        0,
      );
      span.setAttributes({
        "remote_control_program.event_count": events.length,
        "remote_control_program.entry_count": sentEntryCount,
        "remote_control_program.dropped_entry_count": droppedEntryCount,
      });

      try {
        await realtime.publishToCitizens(events);
        recordPublication(batches);
      } catch (error) {
        span.setStatus({ code: SpanStatusCode.ERROR });
        metrics.errors.add(1, { stage: DeliveryStage.Publication });
        // No ids of citizens and no entries. The errors of the realtime port contain only the URL, the status and the answer of the server.
        context.log.error("Failed to publish feed entries to a viewer", {
          eventCount: events.length,
          entryCount: sentEntryCount,
          error,
        });

        if (isClosing) {
          metrics.dropped.add(sentEntryCount, {
            reason: DroppedDataReason.Closed,
          });
          return;
        }

        // The next publication sends them again. The consumer client removes the duplicates of the events that arrived.
        slot.droppedEntryCount += droppedEntryCount;
        slot.waitingEntries.unshift(
          ...batches.flatMap((batch) => batch.map(({ waiting }) => waiting)),
        );
        waitingEntryCount += sentEntryCount;
        applyViewerLimit(slot);
        applyTotalLimit();
      }
    });

  /**
   * Each publication is the root of its own trace. It sends the entries of
   * many uploads, and else it and the timers after it would stay in the
   * trace of the upload that started the first publication of the viewer.
   */
  const startPublication = (viewerCitizenId: string, slot: ViewerSlot) => {
    otelContext.with(ROOT_CONTEXT, () => {
      slot.lastPublicationStartedAt = Date.now();
      slot.publication = publish(viewerCitizenId, slot)
        .catch((error: unknown) => {
          metrics.errors.add(1, { stage: DeliveryStage.Publication });
          context.log.error("Failed to flush the feed entries of a viewer", {
            error,
          });
        })
        .finally(() => {
          slot.publication = null;
          if (isClosing) return;

          slot.timer = setTimeout(
            () => {
              slot.timer = null;
              if (slot.waitingEntries.length > 0)
                startPublication(viewerCitizenId, slot);
              else if (slot.droppedEntryCount === 0)
                slots.delete(viewerCitizenId);
            },
            Math.max(
              0,
              slot.lastPublicationStartedAt +
                PUBLICATION_INTERVAL_MILLISECONDS -
                Date.now(),
            ),
          );
        });
    });
  };

  const getSlot = (viewerCitizenId: string) => {
    let slot = slots.get(viewerCitizenId);
    if (!slot) {
      slot = {
        waitingEntries: [],
        droppedEntryCount: 0,
        lastPublicationStartedAt: 0,
        timer: null,
        publication: null,
      };
      slots.set(viewerCitizenId, slot);
    }

    return slot;
  };

  const collect = async (
    { ownerCitizenId, capabilityId, entries }: FeedEntryDeliveryInput,
    acceptedAt: number,
  ) => {
    const viewers =
      (
        await findViewers(context, {
          ownerCitizenId,
          capabilityIds: [capabilityId],
        })
      ).get(capabilityId) ?? [];

    const changedSlots = new Map<string, ViewerSlot>();
    for (const { viewerCitizenId, visibleTimeRanges } of viewers) {
      const visibleEntries = entries
        .filter((entry) =>
          isInVisibleTimeRanges(visibleTimeRanges, entry.eventAt),
        )
        .map((entry) => ({ entry, acceptedAt }));
      if (visibleEntries.length === 0) continue;

      const slot = getSlot(viewerCitizenId);
      slot.waitingEntries.push(...visibleEntries);
      waitingEntryCount += visibleEntries.length;
      applyViewerLimit(slot);
      changedSlots.set(viewerCitizenId, slot);
    }
    applyTotalLimit();

    // A slot without a running publication and without a timer has no publication in the interval
    for (const [viewerCitizenId, slot] of changedSlots)
      if (!slot.publication && !slot.timer && !isClosing)
        startPublication(viewerCitizenId, slot);
  };

  const closeSlots = async () => {
    await Promise.allSettled(pendingCollections);

    for (const slot of slots.values()) {
      if (slot.timer) clearTimeout(slot.timer);
      slot.timer = null;
    }
    await Promise.allSettled(
      [...slots.values()].flatMap((slot) => slot.publication ?? []),
    );

    for (const [viewerCitizenId, slot] of slots)
      if (slot.waitingEntries.length > 0)
        startPublication(viewerCitizenId, slot);
    await Promise.allSettled(
      [...slots.values()].flatMap((slot) => slot.publication ?? []),
    );

    slots.clear();
    waitingEntryCount = 0;
  };

  return {
    deliver: (input) => {
      if (isClosing || input.entries.length === 0) return;

      const collection: Promise<void> = collect(input, Date.now())
        .catch((error: unknown) => {
          metrics.errors.add(1, { stage: DeliveryStage.Collection });
          // No ids of citizens and no entries
          context.log.error(
            "Failed to collect new feed entries for the viewers",
            {
              capabilityId: input.capabilityId,
              entryCount: input.entries.length,
              error,
            },
          );
        })
        .finally(() => {
          pendingCollections.delete(collection);
        });
      pendingCollections.add(collection);
    },
    close: () => {
      isClosing = true;
      closing ??= closeSlots();
      return closing;
    },
  };
};
