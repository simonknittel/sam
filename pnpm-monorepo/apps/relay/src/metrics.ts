import { metrics } from "@opentelemetry/api";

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
  /**
   * Older than the stale time: the frame waited at the desktop companion for
   * the connection. The value is only in the history.
   */
  Stale = "stale",
}

/** The value of the attribute `result` of `sam.relay.upload.grpc_frames` */
export enum GrpcFrameResult {
  /** The mapping decoded the frame */
  Decoded = "decoded",
  /** The frame did not decode with the mapping of its game version */
  NotDecoded = "not_decoded",
  /** No mapping applies to the upload, for example without a game version */
  WithoutMapping = "without_mapping",
}

/** Why the relay service dropped a live message (the attribute `reason`) */
export enum DroppedLiveMessageReason {
  /** The relay service turned the live lane off while the message was on its way */
  TurnedOff = "turned_off",
  /** More messages than the interval of the live lane permits */
  RateLimit = "rate_limit",
  /** The messages before it wait for a slow relay service */
  Overload = "overload",
  /** The message is not valid, or the runtime did not announce the connector */
  Refused = "refused",
  /** An error of the relay service */
  Failed = "failed",
}

/**
 * The value of the attribute `mapping_version` of the metrics of the frames.
 * Never the game version: the number of the game versions has no limit.
 */
export const toMappingVersionAttribute = (mappingVersion: number | null) =>
  mappingVersion === null ? "none" : String(mappingVersion);

/** The data of an upload (the attribute `data` of `sam.relay.upload.duration`) */
export enum UploadedData {
  /** A batch of the feed `log_entries` */
  LogEntries = "log_entries",
  /** A block of frames of the history lane */
  GrpcFrames = "grpc_frames",
  /** A message of the live lane */
  GrpcLiveFrames = "grpc_live_frames",
}

/** The value of the attribute `result` of `sam.relay.upload.duration` */
export enum UploadResult {
  Accepted = "accepted",
  /** Also a decision of the use case that closes the connection */
  Refused = "refused",
  /** A temporary error of the relay service. The error alert counts it. */
  Failed = "failed",
}

/**
 * The upload of one batch is one transaction. 10 seconds and more show an
 * overload of the database.
 */
const UPLOAD_DURATION_BUCKET_BOUNDARIES_SECONDS = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10,
];

/** A live message has usually 1 to 4 KB, and a maximum of `GRPC_CONNECTOR.maximumBlockBytes` */
const LIVE_MESSAGE_SIZE_BUCKET_BOUNDARIES_BYTES = [
  512, 1_024, 2_048, 4_096, 8_192, 16_384, 65_536, 307_200,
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
    description:
      "The open runtime connections (after the welcome), with the attributes protocol_version and runtime_kind",
  });
  // OpenTelemetry exports only an instrument with a recorded value. With the
  // 0 at the start, the metrics of the relay service exist from the first
  // export, also before the first connection after a restart.
  openConnections.add(0);
  const activeLiveLanes = meter.createUpDownCounter(
    "sam.relay.live_lane.owners",
    {
      unit: "{owner}",
      description: "The owners whose live lane is on, because somebody watches",
    },
  );
  activeLiveLanes.add(0);

  return {
    openConnections,
    activeLiveLanes,
    liveMessageSize: meter.createHistogram("sam.relay.live_lane.message_size", {
      unit: "By",
      description:
        "The size of each live message of a runtime, also of a dropped one",
      advice: {
        explicitBucketBoundaries: LIVE_MESSAGE_SIZE_BUCKET_BOUNDARIES_BYTES,
      },
    }),
    droppedLiveMessages: meter.createCounter(
      "sam.relay.live_lane.dropped_messages",
      {
        unit: "{message}",
        description:
          "The live messages that gave no states, with the attribute reason",
      },
    ),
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
        "The messages that the relay service refused with an ack, with the attributes message_type and error_code. A binary message above the rate gets no ack, and has the message_type binary.",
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
        "The time of the use case of one upload (appendFeedEntries, publishGrpcFrames or publishLiveGrpcFrames), with the attributes data and result",
      advice: {
        explicitBucketBoundaries: UPLOAD_DURATION_BUCKET_BOUNDARIES_SECONDS,
      },
    }),
    uploadedStateValues: meter.createCounter("sam.relay.upload.state_values", {
      unit: "{value}",
      description:
        "The newest values of the states of each upload of frames, with the attributes capability_id and result",
    }),
    stateHistoryRows: meter.createCounter(
      "sam.relay.upload.state_history_rows",
      {
        unit: "{row}",
        description:
          "The rows of the history of the fields, with the attribute capability_id",
      },
    ),
    uploadedGrpcFrames: meter.createCounter("sam.relay.upload.grpc_frames", {
      unit: "{frame}",
      description:
        "The new frames of the accepted uploads, with the attributes mapping_version and result",
    }),
    actionRequests: meter.createCounter("sam.relay.action_requests", {
      unit: "{request}",
      description:
        "The action requests of the app, with the attribute result (applied, refused, unavailable, expired or failed)",
    }),
    ignoredActionResults: meter.createCounter(
      "sam.relay.ignored_action_results",
      {
        unit: "{message}",
        description:
          "The action_result messages without a waiting request, for example after the end of the wait",
      },
    ),
    refusedStateFields: meter.createCounter(
      "sam.relay.upload.refused_state_fields",
      {
        unit: "{field}",
        description:
          "The fields of the decoded frames that the schemas of the states refused, with the attributes capability_id, field, issue_code (the code of the Zod issue, for example too_small) and mapping_version",
      },
    ),
  };
};

export type RelayMetrics = ReturnType<typeof createRelayMetrics>;
