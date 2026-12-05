import { metrics } from "@opentelemetry/api";
import { IgnoredStateValueReason } from "@sam-monorepo/application";

/**
 * The value of the attribute `reason` of `sam.relay.closes` for a close
 * without a reason of the protocol
 */
export enum UnexplainedCloseReason {
  /** The runtime or the network closed the connection */
  ClosedByRuntime = "closed_by_runtime",
  /** The runtime sent a message above `RELAY_LIMITS.maximumMessageBytes` (close code 1009) */
  MessageTooLarge = "message_too_large",
  /** A different defect of the WebSocket protocol, for example a binary frame that is not valid */
  ProtocolError = "protocol_error",
  /** A temporary error of the relay service in the handshake (close code 1011) */
  InternalError = "internal_error",
}

/** The value of the attribute `result` of `sam.relay.upload.entries` */
export enum FeedEntryResult {
  /** Stored as a new entry */
  New = "new",
  /** Valid, but the relay service had the entry already */
  Duplicate = "duplicate",
  /** Not accepted by `appendFeedEntries` */
  Refused = "refused",
}

/** The value of the attribute `result` of `sam.relay.upload.state_values` */
export enum StateValueResult {
  /** Replaced the current state */
  Stored = "stored",
  /** Not newer than the current state of the runtime, thus ignored */
  Outdated = "outdated",
  /**
   * A changed value within the minimum interval. It waits for the end of the
   * interval: then the counter counts it again, as stored, when no newer
   * value replaced it.
   */
  Waiting = "waiting",
  /** The same value as the current state, before the keep-alive */
  Unchanged = "unchanged",
}

export const getResultOfIgnoredValue = (
  reason: IgnoredStateValueReason,
): StateValueResult => {
  switch (reason) {
    case IgnoredStateValueReason.Outdated:
      return StateValueResult.Outdated;

    case IgnoredStateValueReason.Waiting:
      return StateValueResult.Waiting;

    case IgnoredStateValueReason.Unchanged:
      return StateValueResult.Unchanged;

    default:
      throw new Error(
        `Unknown reason of an ignored value: ${reason satisfies never}`,
      );
  }
};

/** The value of the attribute `result` of `sam.relay.upload.grpc_frames` */
export enum GrpcFrameResult {
  /** The mapping decoded the frame */
  Decoded = "decoded",
  /** The frame did not decode with the mapping of its game version */
  NotDecoded = "not_decoded",
  /** No mapping applies to the batch, for example without a game version */
  WithoutMapping = "without_mapping",
}

/**
 * The value of the attribute `mapping_version` of the metrics of the frames.
 * Never the game version: the number of the game versions has no limit.
 */
export const toMappingVersionAttribute = (mappingVersion: number | null) =>
  mappingVersion === null ? "none" : String(mappingVersion);

/**
 * The value of the attribute `result` of `sam.relay.upload.duration` and
 * `sam.relay.upload.state_duration`
 */
export enum UploadResult {
  Accepted = "accepted",
  Refused = "refused",
  Failed = "failed",
}

/**
 * The upload of one batch is one transaction. 10 seconds and more show an
 * overload of the database.
 */
const UPLOAD_DURATION_BUCKET_BOUNDARIES_SECONDS = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10,
];

/**
 * The metrics of the connections of the relay service. The delivery has its
 * own metrics (`delivery/deliveryMetrics.ts`). Call it after the start of the
 * OpenTelemetry SDK: before the SDK registers its meter provider, the API
 * gives instruments that record nothing.
 */
export const createRelayMetrics = () => {
  const meter = metrics.getMeter("sam-relay");

  const openConnections = meter.createUpDownCounter("sam.relay.connections", {
    unit: "{connection}",
    description: "The open runtime connections (after the welcome)",
  });
  // OpenTelemetry exports only an instrument with a recorded value. With the
  // 0 at the start, the metrics of the relay service exist from the first
  // export, also before the first connection after a restart.
  openConnections.add(0);

  return {
    openConnections,
    messages: meter.createCounter("sam.relay.messages", {
      unit: "{message}",
      description:
        "The messages of the runtimes, with the attribute message_type (not_valid for a message that the relay service cannot read)",
    }),
    refusals: meter.createCounter("sam.relay.refusals", {
      unit: "{refusal}",
      description: "The refused hello messages, with the attribute reason",
    }),
    closes: meter.createCounter("sam.relay.closes", {
      unit: "{close}",
      description: "The closed runtime connections, with the attribute reason",
    }),
    refusedMessages: meter.createCounter("sam.relay.refused_messages", {
      unit: "{message}",
      description:
        "The messages that the relay service refused with an ack, with the attributes message_type and error_code",
    }),
    uploadedEntries: meter.createCounter("sam.relay.upload.entries", {
      unit: "{entry}",
      description:
        "The entries of the uploaded batches, with the attributes capability_id and result",
    }),
    uploadBudgetRefusals: meter.createCounter(
      "sam.relay.upload.budget_refusals",
      {
        unit: "{batch}",
        description:
          "The batches that the relay service refused, because their owner used the hourly budget of entries, with the attribute capability_id",
      },
    ),
    uploadDuration: meter.createHistogram("sam.relay.upload.duration", {
      unit: "s",
      description:
        "The time of appendFeedEntries for one batch, with the attributes capability_id and result",
      advice: {
        explicitBucketBoundaries: UPLOAD_DURATION_BUCKET_BOUNDARIES_SECONDS,
      },
    }),
    uploadedStateValues: meter.createCounter("sam.relay.upload.state_values", {
      unit: "{value}",
      description:
        "The values that the relay service derived from the grpc_frames messages, and the waiting values at the end of their interval, with the attributes capability_id and result",
    }),
    stateHistoryRows: meter.createCounter(
      "sam.relay.upload.state_history_rows",
      {
        unit: "{row}",
        description:
          "The history rows of the accepted state values, with the attribute capability_id",
      },
    ),
    stateUploadDuration: meter.createHistogram(
      "sam.relay.upload.state_duration",
      {
        unit: "s",
        description:
          "The time of publishGrpcFrames for one grpc_frames message, with the attribute result",
        advice: {
          explicitBucketBoundaries: UPLOAD_DURATION_BUCKET_BOUNDARIES_SECONDS,
        },
      },
    ),
    uploadedGrpcFrames: meter.createCounter("sam.relay.upload.grpc_frames", {
      unit: "{frame}",
      description:
        "The frames of the accepted grpc_frames messages, with the attributes mapping_version and result",
    }),
    refusedStateFields: meter.createCounter(
      "sam.relay.upload.refused_state_fields",
      {
        unit: "{field}",
        description:
          "The fields of the decoded frames that the schemas of the states refused, with the attributes capability_id, field and mapping_version",
      },
    ),
    rawFrames: meter.createCounter("sam.relay.upload.raw_frames", {
      unit: "{frame}",
      description:
        "The raw frames that the relay service stored, with the attribute mapping_version",
    }),
  };
};

export type RelayMetrics = ReturnType<typeof createRelayMetrics>;
