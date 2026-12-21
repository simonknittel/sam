import {
  metrics,
  type Attributes,
  type MetricOptions,
} from "@opentelemetry/api";

/** Why a delivery dropped data for a viewer (the attribute `reason`) */
export enum DroppedDataReason {
  /** Only the feed entries: the viewer had `MAXIMUM_WAITING_ENTRIES_PER_VIEWER` waiting entries */
  ViewerLimit = "viewer_limit",
  /** Only the feed entries: all viewers together had `MAXIMUM_WAITING_ENTRIES` waiting entries */
  TotalLimit = "total_limit",
  /** Only the feed entries: they waited longer than `MAXIMUM_WAITING_MILLISECONDS` */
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
 * upper buckets show the publications again after a failure.
 */
const DELAY_BUCKET_BOUNDARIES_SECONDS = [
  0.05, 0.1, 0.25, 0.5, 1, 1.5, 2, 2.5, 3, 5, 7.5, 10,
];

/** The data of a delivery (the attribute `data`) */
export enum DeliveredData {
  LogEntries = "log_entries",
  States = "states",
}

/**
 * The instruments of one delivery. They add the attribute `data` to each
 * value, thus both deliveries share one set of instruments. Call it after
 * the start of the OpenTelemetry SDK: before the SDK registers its meter
 * provider, the API gives instruments that record nothing.
 */
export const createDeliveryMetrics = (data: DeliveredData) => {
  const meter = metrics.getMeter("sam-relay");
  const withData = (attributes: Attributes = {}) => ({ ...attributes, data });
  const createCounter = (name: string, options: MetricOptions) => {
    const counter = meter.createCounter(name, options);
    return {
      add: (value: number, attributes?: Attributes) =>
        counter.add(value, withData(attributes)),
    };
  };
  const createDelayHistogram = (name: string, options: MetricOptions) => {
    const histogram = meter.createHistogram(name, {
      ...options,
      advice: { explicitBucketBoundaries: DELAY_BUCKET_BOUNDARIES_SECONDS },
    });
    return {
      record: (value: number, attributes?: Attributes) =>
        histogram.record(value, withData(attributes)),
    };
  };

  return {
    delivered: createCounter("sam.relay.delivery.items", {
      unit: "{item}",
      description:
        "The entries or the states in the events that the realtime server accepted, with the attribute data, and for the states the attribute form. One item for two viewers counts two times.",
    }),
    deliveredEvents: createCounter("sam.relay.delivery.events", {
      unit: "{event}",
      description:
        "The events that the realtime server accepted, with the attribute data",
    }),
    delay: createDelayHistogram("sam.relay.delivery.delay", {
      unit: "s",
      description:
        "The time from the acceptance of the oldest item of an event to the publication of the event, with the attribute data",
    }),
    /** Only the states */
    liveDelay: createDelayHistogram("sam.relay.delivery.live_delay", {
      unit: "s",
      description:
        "The time from the observation of the newest frame of a live message at the desktop companion to the publication of its states, with the attribute data",
    }),
    dropped: createCounter("sam.relay.delivery.dropped_items", {
      unit: "{item}",
      description:
        "The items that the delivery dropped for a viewer, with the attributes data and reason",
    }),
    errors: createCounter("sam.relay.delivery.errors", {
      unit: "{error}",
      description:
        "The failed steps of the delivery, with the attributes data and stage",
    }),
  };
};
