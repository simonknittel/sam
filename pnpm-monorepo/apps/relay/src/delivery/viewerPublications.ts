import { context as otelContext, ROOT_CONTEXT } from "@opentelemetry/api";
import type {
  ApplicationContext,
  FindWatchingViewersInput,
  WatchingViewers,
} from "@sam-monorepo/application";

/**
 * A maximum of one publication to each viewer in this interval (see
 * "Channels" of `docs/architecture/remote-control-program/README.md`)
 */
export const PUBLICATION_INTERVAL_MILLISECONDS = 2_000;

/**
 * The access check is at the acceptance of the data (the state delivery
 * reuses a check for `VIEWER_REUSE_MILLISECONDS`). Data that waits longer,
 * for example after failed publications, goes away. Thus a revoked grant
 * stops the data within seconds (principle 5).
 */
export const MAXIMUM_WAITING_MILLISECONDS = 10_000;

/**
 * Soketi limits only the data of an event. The margin also covers the
 * channel name (a maximum of 164 characters), the event name and the JSON
 * of the HTTP API, for a realtime server that counts them.
 */
const EVENT_ENVELOPE_MARGIN_BYTES = 1_024;

/** The options of each delivery */
export interface DeliveryOptions {
  readonly context: ApplicationContext;
  /**
   * The size limit of the realtime server for the data of one event, in
   * bytes (see `PUSHER_CHANNELS_MAXIMUM_EVENT_PAYLOAD_KILOBYTES` and
   * docs/development/setup-test-and-production.md#10-set-up-the-relay-service-of-the-remote-control-program)
   */
  readonly maximumEventPayloadBytes: number;
  /** For the tests. The default is the use case `findWatchingViewers`. */
  readonly findWatchingViewers?: (
    context: ApplicationContext,
    input: FindWatchingViewersInput,
  ) => Promise<WatchingViewers>;
}

/** The limit of the payload of one event without the margin for the envelope */
export const getMaximumPayloadBytes = (maximumEventPayloadBytes: number) =>
  Math.max(0, maximumEventPayloadBytes - EVENT_ENVELOPE_MARGIN_BYTES);

/**
 * The parts of a delivery that depend on its data, for example the feed
 * entries or the states
 */
export interface ViewerPublicationHandlers<Input, Queue> {
  /** The queue of a viewer without waiting data */
  readonly createQueue: () => Queue;
  /**
   * Checks the access and puts the data of the input into the queues of the
   * viewers (`getQueue`). Gives the viewers whose queue changed.
   */
  readonly collect: (
    input: Input,
    acceptedAt: number,
    getQueue: (viewerCitizenId: string) => Queue,
  ) => Promise<Iterable<string>>;
  /** Publishes the waiting data of the queue of one viewer, and takes it from the queue */
  readonly publish: (viewerCitizenId: string, queue: Queue) => Promise<void>;
  readonly hasWaitingData: (queue: Queue) => boolean;
  /**
   * False keeps a queue without waiting data until the next publication, for
   * example for a count that the next event tells the viewer
   */
  readonly canRemove: (queue: Queue) => boolean;
  readonly onCollectionError: (error: unknown, input: Input) => void;
  readonly onPublicationError: (error: unknown) => void;
}

/** The queue of one viewer and the timing of its publications */
interface ViewerSlot<Queue> {
  readonly queue: Queue;
  lastPublicationStartedAt: number | null;
  /** The end of the interval after the last publication */
  timer: ReturnType<typeof setTimeout> | null;
  /** The running publication. It does not reject. */
  publication: Promise<void> | null;
}

/**
 * The timing of the publications of a delivery to the watching viewers: a
 * viewer gets a maximum of one publication in the interval. The first data
 * of a quiet viewer goes out at once, the next data at the end of the
 * interval. The state is in memory.
 */
export class ViewerPublications<Input, Queue> {
  readonly #handlers: ViewerPublicationHandlers<Input, Queue>;
  readonly #slots = new Map<string, ViewerSlot<Queue>>();
  readonly #pendingCollections = new Set<Promise<void>>();
  #isClosing = false;
  #closing: Promise<void> | null = null;

  constructor(handlers: ViewerPublicationHandlers<Input, Queue>) {
    this.#handlers = handlers;
  }

  /** True after the start of `close()`. A failed publication then drops its data. */
  get isClosing() {
    return this.#isClosing;
  }

  /** The queues of all viewers, for a limit of all queues */
  get queues() {
    return Array.from(this.#slots.values(), (slot) => slot.queue);
  }

  /** Does not throw and does not wait. Does nothing after the start of `close()`. */
  deliver(input: Input) {
    if (this.#isClosing) return;

    const collection: Promise<void> = this.#collect(input, Date.now())
      .catch((error: unknown) => {
        this.#handlers.onCollectionError(error, input);
      })
      .finally(() => {
        this.#pendingCollections.delete(collection);
      });
    this.#pendingCollections.add(collection);
  }

  /**
   * The controlled close: waits for the running access checks, publishes the
   * waiting data, then stops the timers
   */
  close() {
    this.#isClosing = true;
    this.#closing ??= this.#closeSlots();
    return this.#closing;
  }

  #getSlot(viewerCitizenId: string) {
    let slot = this.#slots.get(viewerCitizenId);
    if (!slot) {
      slot = {
        queue: this.#handlers.createQueue(),
        lastPublicationStartedAt: null,
        timer: null,
        publication: null,
      };
      this.#slots.set(viewerCitizenId, slot);
    }

    return slot;
  }

  async #collect(input: Input, acceptedAt: number) {
    const changedViewerCitizenIds = await this.#handlers.collect(
      input,
      acceptedAt,
      (viewerCitizenId) => this.#getSlot(viewerCitizenId).queue,
    );

    // A slot without a running publication and without a timer has no publication in the interval
    for (const viewerCitizenId of changedViewerCitizenIds) {
      const slot = this.#slots.get(viewerCitizenId);
      if (slot && !slot.publication && !slot.timer && !this.#isClosing)
        this.#startPublication(viewerCitizenId, slot);
    }
  }

  /**
   * Each publication is the root of its own trace. It sends the data of
   * many uploads, and else it and the timers after it would stay in the
   * trace of the upload that started the first publication of the viewer.
   */
  #startPublication(viewerCitizenId: string, slot: ViewerSlot<Queue>) {
    otelContext.with(ROOT_CONTEXT, () => {
      slot.lastPublicationStartedAt = Date.now();
      slot.publication = this.#handlers
        .publish(viewerCitizenId, slot.queue)
        .catch((error: unknown) => {
          this.#handlers.onPublicationError(error);
        })
        .finally(() => {
          slot.publication = null;
          if (this.#isClosing) return;

          const remainingMilliseconds =
            (slot.lastPublicationStartedAt ?? 0) +
            PUBLICATION_INTERVAL_MILLISECONDS -
            Date.now();
          slot.timer = setTimeout(
            () => {
              this.#handleIntervalEnd(viewerCitizenId, slot);
            },
            Math.max(0, remainingMilliseconds),
          );
        });
    });
  }

  #handleIntervalEnd(viewerCitizenId: string, slot: ViewerSlot<Queue>) {
    slot.timer = null;
    if (this.#handlers.hasWaitingData(slot.queue))
      this.#startPublication(viewerCitizenId, slot);
    else if (this.#handlers.canRemove(slot.queue))
      this.#slots.delete(viewerCitizenId);
  }

  async #closeSlots() {
    await Promise.allSettled(this.#pendingCollections);

    for (const slot of this.#slots.values()) {
      if (slot.timer) clearTimeout(slot.timer);
      slot.timer = null;
    }
    await Promise.allSettled(
      Array.from(this.#slots.values(), (slot) => slot.publication),
    );

    for (const [viewerCitizenId, slot] of this.#slots)
      if (this.#handlers.hasWaitingData(slot.queue))
        this.#startPublication(viewerCitizenId, slot);
    await Promise.allSettled(
      Array.from(this.#slots.values(), (slot) => slot.publication),
    );

    this.#slots.clear();
  }
}
