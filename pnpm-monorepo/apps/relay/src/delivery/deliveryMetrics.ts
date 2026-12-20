import { metrics } from "@opentelemetry/api";

/** Why a delivery dropped data for a viewer (the attribute `reason`) */
export enum DroppedDataReason {
  /** Only the feed entries: the viewer had `MAXIMUM_WAITING_ENTRIES_PER_VIEWER` waiting entries */
  ViewerLimit = "viewer_limit",
  /** Only the feed entries: all viewers together had `MAXIMUM_WAITING_ENTRIES` waiting entries */
  TotalLimit = "total_limit",
  /** The data waited longer than `MAXIMUM_WAITING_MILLISECONDS` */
  Expired = "expired",
  /** One entry or one state alone is larger than the size limit of an event */
  TooLarge = "too_large",
  /** The publication at the controlled close failed */
  Closed = "closed",
}

/** The form of a delivered state (the attribute `form`) */
export enum DeliveredStateForm {
  Full = "full",
  /** Only the changed fields */
  Change = "change",
}

/** The step of the delivery that failed (the attribute `stage`) */
export enum DeliveryStage {
  /** `findWatchingViewers` and the queue of the data for each viewer */
  Collection = "collection",
  /** `publishToCitizens` of the realtime port */
  Publication = "publication",
}

/**
 * The bucket boundaries of the delay in seconds. Usually the delay is
 * between 0 and the interval of the publications (a maximum of 2 seconds). The
 * upper buckets show the publications again after a failure
 * (`MAXIMUM_WAITING_MILLISECONDS`).
 */
const DELAY_BUCKET_BOUNDARIES_SECONDS = [
  0.05, 0.1, 0.25, 0.5, 1, 1.5, 2, 2.5, 3, 5, 7.5, 10,
];

/** The names of the instruments of one delivery */
interface DeliveryMetricNames {
  /** For example `sam.relay.delivery` */
  readonly prefix: string;
  /** The data in the plural, for example `entries` */
  readonly items: string;
  /** The unit of one item, for example `entry` */
  readonly item: string;
}

const FEED_ENTRY_METRIC_NAMES: DeliveryMetricNames = {
  prefix: "sam.relay.delivery",
  items: "entries",
  item: "entry",
};

const STATE_METRIC_NAMES: DeliveryMetricNames = {
  prefix: "sam.relay.state_delivery",
  items: "states",
  item: "state",
};

const createMetrics = ({ prefix, items, item }: DeliveryMetricNames) => {
  const meter = metrics.getMeter("sam-relay");

  return {
    delivered: meter.createCounter(`${prefix}.${items}`, {
      unit: `{${item}}`,
      description: `The ${items} in the events that the realtime server accepted. One ${item} for two viewers counts two times.`,
    }),
    deliveredEvents: meter.createCounter(`${prefix}.events`, {
      unit: "{event}",
      description: "The events that the realtime server accepted",
    }),
    delay: meter.createHistogram(`${prefix}.delay`, {
      unit: "s",
      description: `The time from the acceptance of the oldest ${item} of an event to the publication of the event`,
      advice: { explicitBucketBoundaries: DELAY_BUCKET_BOUNDARIES_SECONDS },
    }),
    dropped: meter.createCounter(`${prefix}.dropped_${items}`, {
      unit: `{${item}}`,
      description: `The ${items} that the delivery dropped for a viewer, with the attribute reason`,
    }),
    errors: meter.createCounter(`${prefix}.errors`, {
      unit: "{error}",
      description: "The failed steps of the delivery, with the attribute stage",
    }),
  };
};

/**
 * The instruments of the delivery of the feed entries. Call it after the
 * start of the OpenTelemetry SDK: before the SDK registers its meter
 * provider, the API gives instruments that record nothing.
 */
export const createFeedEntryDeliveryMetrics = () =>
  createMetrics(FEED_ENTRY_METRIC_NAMES);

/** The instruments of the delivery of the states, like `createFeedEntryDeliveryMetrics()` */
export const createStateDeliveryMetrics = () => ({
  ...createMetrics(STATE_METRIC_NAMES),
  liveDelay: metrics
    .getMeter("sam-relay")
    .createHistogram(`${STATE_METRIC_NAMES.prefix}.live_delay`, {
      unit: "s",
      description:
        "The time from the observation of the newest frame of a live message at the desktop companion to the publication of its states",
      advice: { explicitBucketBoundaries: DELAY_BUCKET_BOUNDARIES_SECONDS },
    }),
});

export type DeliveryMetrics = ReturnType<typeof createMetrics>;
