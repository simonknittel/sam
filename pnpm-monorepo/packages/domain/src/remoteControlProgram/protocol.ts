import * as z from "zod";
import {
  LOG_ANALYZER_ENTRY_HASH_PATTERN,
  LogAnalyzerEntryType,
} from "../logAnalyzer/logAnalyzerEntries.js";
import {
  ACTION_CAPABILITY_IDS,
  CapabilityId,
  catalogCapabilityIdSchema,
  ConnectorId,
  GAME_ACTIONS_CAPABILITY,
  GRPC_CONNECTOR,
  LOG_ENTRIES_CAPABILITY,
  RELAY_LIMITS,
  RuntimeKind,
  type ActionCapabilityId,
} from "./catalog.js";
import { gameActionNameSchema } from "./gameActions.js";
import {
  gameBuildSchema,
  gameEnvironmentSchema,
  gameVersionSchema,
} from "./logFileHeader.js";

/**
 * The protocol between a runtime and the relay service over one WebSocket
 * connection (see `docs/architecture/remote-control-program/README.md#protocol`). Each
 * message is one JSON object in a text frame, except the messages with the
 * frames of the game from protocol 8 (see `binaryUpMessages.ts`). The desktop
 * companion (Rust) gets its types from the JSON Schema of these schemas
 * (decision 5).
 *
 * The order of the messages:
 *
 * 1. The runtime sends `hello`. The relay answers with `welcome`, or with
 *    `refusal` and then closes the connection with the code of the reason.
 * 2. The runtime sends `announce` after the `welcome`, and again after each
 *    change of its connectors or of its local access layer.
 * 3. The relay answers each later message of the runtime with an `ack`. The
 *    runtime sends a batch again until it gets the `ack`. Exception: the
 *    relay answers an accepted `feed_entry_keys_request` with
 *    `feed_entry_keys`, and a refused one with an `ack`.
 * 4. The relay sends `close` before it closes the connection.
 * 5. Protocol 6: the relay sends `action_request` to a runtime whose
 *    announcement has the action rule of the capability on. The runtime
 *    answers with `action_result`, and the relay answers it with an `ack`.
 * 6. Protocol 8: the relay sends `live_lane` to turn the live lane of the
 *    gRPC connector on or off. The runtime does not answer it. The relay
 *    does not answer the messages of the live lane.
 *
 * Compatibility: the relay accepts a `hello` of the protocol versions from
 * `MINIMUM_RELAY_PROTOCOL_VERSION` to `RELAY_PROTOCOL_VERSION`. The schemas
 * refuse unknown message types and unknown enum values. Thus a change that a
 * runtime of an older protocol version cannot read (a new message type, a new
 * required field, a new enum value in a message to the runtime) needs a new
 * protocol version. A relay that accepts an older version next to a newer one
 * must not read or send the message types of the newer version on a
 * connection of the older version (see `isUpMessageTypeOfProtocolVersion`).
 */

/**
 * The version of this code. The browser runtime always sends it. Version 5
 * announces the switch of a connector in `connector_rules`, and accepts only
 * the capabilities of the catalog in `announce`. Version 6 adds the actions:
 * `action_rules` in `announce`, `action_request` and `action_result`. In
 * version 7, `grpc_frame_block` replaces `grpc_frames`. Version 8 adds the
 * live lane, and sends the frames of the game in binary messages (see
 * `binaryUpMessages.ts`).
 */
export const RELAY_PROTOCOL_VERSION = 8;

/** The first protocol version with the actions */
export const ACTIONS_PROTOCOL_VERSION = 6;

/** The first protocol version with `grpc_frame_block`, and without `grpc_frames` */
export const GRPC_FRAME_BLOCK_PROTOCOL_VERSION = 7;

/**
 * The first protocol version with `live_lane` and with the binary messages,
 * and without the text message `grpc_frame_block`
 */
export const LIVE_LANE_PROTOCOL_VERSION = 8;

/**
 * The version of the oldest supported release of the desktop companion. A
 * new protocol version does not change it, thus a published program can
 * still connect. It goes up only on purpose: the relay then refuses a
 * `hello` of an older version with `update_necessary`, and the program
 * offers its update.
 */
export const MINIMUM_RELAY_PROTOCOL_VERSION = 5;

/** The messages from the runtime to the relay */
export enum UpMessageType {
  Hello = "hello",
  Announce = "announce",
  Heartbeat = "heartbeat",
  TokenRenewal = "token_renewal",
  FeedEntries = "feed_entries",
  FeedEntryKeysRequest = "feed_entry_keys_request",
  /** Up to protocol 6 */
  GrpcFrames = "grpc_frames",
  /** Only protocol 7. Protocol 8 has the binary message of the same name. */
  GrpcFrameBlock = "grpc_frame_block",
  /** The answer of the runtime to an `action_request` */
  ActionResult = "action_result",
}

interface ProtocolVersionRange {
  readonly first: number;
  /** Null: up to the current version */
  readonly last: number | null;
}

/** The protocol versions that have each type of the messages to the relay */
const UP_MESSAGE_TYPE_PROTOCOL_VERSIONS = {
  [UpMessageType.Hello]: { first: 1, last: null },
  [UpMessageType.Announce]: { first: 1, last: null },
  [UpMessageType.Heartbeat]: { first: 1, last: null },
  [UpMessageType.TokenRenewal]: { first: 1, last: null },
  [UpMessageType.FeedEntries]: { first: 1, last: null },
  [UpMessageType.FeedEntryKeysRequest]: { first: 2, last: null },
  [UpMessageType.GrpcFrames]: {
    first: 4,
    last: GRPC_FRAME_BLOCK_PROTOCOL_VERSION - 1,
  },
  [UpMessageType.GrpcFrameBlock]: {
    first: GRPC_FRAME_BLOCK_PROTOCOL_VERSION,
    last: LIVE_LANE_PROTOCOL_VERSION - 1,
  },
  [UpMessageType.ActionResult]: { first: ACTIONS_PROTOCOL_VERSION, last: null },
} as const satisfies Record<UpMessageType, ProtocolVersionRange>;

/**
 * The relay refuses a message of a type that the protocol version of the
 * connection does not have, with `message_not_valid`
 */
export const isUpMessageTypeOfProtocolVersion = (
  type: UpMessageType,
  protocolVersion: number,
) => {
  const { first, last }: ProtocolVersionRange =
    UP_MESSAGE_TYPE_PROTOCOL_VERSIONS[type];
  return protocolVersion >= first && (last === null || protocolVersion <= last);
};

/** The messages from the relay to the runtime */
export enum DownMessageType {
  Welcome = "welcome",
  Refusal = "refusal",
  Acknowledgement = "ack",
  Close = "close",
  FeedEntryKeys = "feed_entry_keys",
  /**
   * A request of a consumer to apply an action. Only on a connection of the
   * protocol version `ACTIONS_PROTOCOL_VERSION` or higher.
   */
  ActionRequest = "action_request",
  /**
   * Turns the live lane of the gRPC connector on or off. Only on a connection
   * of the protocol version `LIVE_LANE_PROTOCOL_VERSION` or higher.
   */
  LiveLane = "live_lane",
}

/**
 * Why the relay refuses a `hello` or closes a connection. Each reason has a
 * close code of the WebSocket (`RELAY_CLOSE_CODES`). See
 * `shouldReconnectAfterClose` for the reasons that make the runtime connect
 * again.
 */
export enum RelayCloseReason {
  /**
   * No valid token: the token is missing, expired, or the renewal did not
   * come within the grace time
   */
  TokenNotValid = "token_not_valid",
  /** The protocol version of the runtime is older than the minimum version */
  UpdateNecessary = "update_necessary",
  /** The protocol version of the runtime is newer than the relay knows */
  ProtocolVersionTooNew = "protocol_version_too_new",
  /** The relay service stops, for example for a new release */
  RelayServiceRestart = "relay_service_restart",
  /** The runtime made more than `RELAY_LIMITS.maximumErrorsPerMinute` errors */
  TooManyErrors = "too_many_errors",
  /** The owner has `RELAY_LIMITS.maximumRuntimesPerOwner` runtimes online */
  TooManyRuntimes = "too_many_runtimes",
  /**
   * The user is banned, or has no `remoteControlProgram;use` or no citizen
   * any more, or the OAuth grant of the desktop companion is revoked
   */
  AccessDenied = "access_denied",
  /** The switch of the full Remote Control Program is off */
  ProgramTurnedOff = "program_turned_off",
  /** A new connection with the same runtime id replaced this connection */
  Replaced = "replaced",
  /** No `heartbeat` in `RELAY_LIMITS.presenceLeaseMilliseconds` */
  HeartbeatMissing = "heartbeat_missing",
}

/** The private range 4000 to 4999 of the WebSocket close codes */
export const RELAY_CLOSE_CODES = {
  [RelayCloseReason.TokenNotValid]: 4000,
  [RelayCloseReason.UpdateNecessary]: 4001,
  [RelayCloseReason.ProtocolVersionTooNew]: 4002,
  [RelayCloseReason.RelayServiceRestart]: 4003,
  [RelayCloseReason.TooManyErrors]: 4004,
  [RelayCloseReason.TooManyRuntimes]: 4005,
  [RelayCloseReason.AccessDenied]: 4006,
  [RelayCloseReason.ProgramTurnedOff]: 4007,
  [RelayCloseReason.Replaced]: 4008,
  [RelayCloseReason.HeartbeatMissing]: 4009,
} as const satisfies Record<RelayCloseReason, number>;

const CLOSE_REASONS_BY_CODE = new Map<number, RelayCloseReason>(
  Object.values(RelayCloseReason).map((reason) => [
    RELAY_CLOSE_CODES[reason],
    reason,
  ]),
);

/** Null for a code that the relay does not send, for example 1006 */
export const getRelayCloseReasonOfCode = (code: number) =>
  CLOSE_REASONS_BY_CODE.get(code) ?? null;

/**
 * Tells if the runtime connects again after a close. The runtime connects
 * again after a random delay that grows with each failed attempt. Null is a
 * close without a reason of the relay, for example a lost network
 * connection (1006).
 */
export const shouldReconnectAfterClose = (reason: RelayCloseReason | null) => {
  if (reason === null) return true;

  switch (reason) {
    // The runtime gets a new token. The token route refuses a user without access.
    case RelayCloseReason.TokenNotValid:
    case RelayCloseReason.ProtocolVersionTooNew:
    case RelayCloseReason.RelayServiceRestart:
    case RelayCloseReason.TooManyErrors:
    // A different runtime of the owner can go offline
    case RelayCloseReason.TooManyRuntimes:
    case RelayCloseReason.ProgramTurnedOff:
    case RelayCloseReason.HeartbeatMissing:
      return true;

    // The runtime tells the owner to update (the browser runtime: to reload the page)
    case RelayCloseReason.UpdateNecessary:
    // The runtime tells the owner. A page reload starts a new attempt.
    case RelayCloseReason.AccessDenied:
    // The newer connection of the same runtime continues
    case RelayCloseReason.Replaced:
      return false;

    default:
      throw new Error(`Unknown close reason: ${reason satisfies never}`);
  }
};

/** Null when the relay accepts the protocol version */
export const getRefusalReasonOfProtocolVersion = (protocolVersion: number) => {
  if (protocolVersion < MINIMUM_RELAY_PROTOCOL_VERSION)
    return RelayCloseReason.UpdateNecessary;
  if (protocolVersion > RELAY_PROTOCOL_VERSION)
    return RelayCloseReason.ProtocolVersionTooNew;
  return null;
};

export enum AcknowledgementResult {
  Accepted = "accepted",
  Refused = "refused",
}

/**
 * Why the relay refused a message. "Send again" tells if the runtime sends
 * the same message again after a delay.
 */
export enum AcknowledgementErrorCode {
  /**
   * The content does not match the schema of its type, or the type is newer
   * than the protocol version of the connection. Do not send again.
   */
  MessageNotValid = "message_not_valid",
  /**
   * The runtime did not announce the connector or the capability of the
   * batch. Send again after the `announce`.
   */
  CapabilityNotAnnounced = "capability_not_announced",
  /**
   * The runtime sent above the rate of the message type, for example of the
   * capability of a batch or of the frame batches (see
   * `minimumUploadIntervalMilliseconds`), or of `feed_entry_keys_request`
   * (see `RELAY_LIMITS`). Send again after the interval.
   */
  RateLimitExceeded = "rate_limit_exceeded",
  /**
   * An entry does not match its pattern, still contains an IP address or has
   * no valid time. Do not send again.
   */
  EntriesNotValid = "entries_not_valid",
  /**
   * The relay could not verify the token of a `token_renewal`. Send again
   * with a new token. The relay closes the connection when the grace time of
   * the last valid token ends.
   */
  TokenNotValid = "token_not_valid",
  /** A temporary error of the relay. Send again. */
  InternalError = "internal_error",
}

/**
 * Bounds the length of the type in the envelope, which the relay reads
 * before it knows the type
 */
const MAXIMUM_MESSAGE_TYPE_LENGTH = 64;

/**
 * An ES256 token of SAM has approximately 600 characters. The limit leaves
 * space for more claims.
 */
const MAXIMUM_TOKEN_LENGTH = 4_096;

/** For example "1.2.3" or the short hash of a commit */
const MAXIMUM_RUNTIME_VERSION_LENGTH = 64;

/** Far above the catalog. The limits bound the work for one message. */
const MAXIMUM_ANNOUNCED_CONNECTORS = 16;
const MAXIMUM_ANNOUNCED_CAPABILITIES = 64;

/**
 * A UUID in lowercase letters, as `crypto.randomUUID()` and the `uuid` crate
 * of Rust make it. The runtime makes it once and keeps it. Lowercase only,
 * because the database compares the text.
 */
const RUNTIME_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const RUNTIME_VERSION_PATTERN = /^[0-9A-Za-z._+-]+$/;

export const runtimeIdSchema = z.string().regex(RUNTIME_ID_PATTERN);

/**
 * A connection token of the protocol. The internal requests of the app to the
 * relay service have tokens of the same kind and size.
 */
export const connectionTokenSchema = z
  .string()
  .min(1)
  .max(MAXIMUM_TOKEN_LENGTH);

export const runtimeVersionSchema = z
  .string()
  .min(1)
  .max(MAXIMUM_RUNTIME_VERSION_LENGTH)
  .regex(RUNTIME_VERSION_PATTERN);

export const protocolVersionSchema = z.int32().min(1);

export const messageIdSchema = z.uuid();
const versionSchema = z.int32().min(1);

/**
 * The format of a time accepts any number of digits after the seconds. A
 * time with nanoseconds has 30 characters. The limit bounds the text.
 */
const MAXIMUM_TIME_LENGTH = 64;

/** A time in UTC, for example `2026-11-29T09:52:10.250Z` */
export const timeSchema = z.iso.datetime().max(MAXIMUM_TIME_LENGTH);

/** The unique key of a feed entry: for `log_entries`, its hash (`createLogEntryHash`) */
const feedEntryKeySchema = z.string().regex(LOG_ANALYZER_ENTRY_HASH_PATTERN);

const envelopeSchema = z.object({
  type: z.string().max(MAXIMUM_MESSAGE_TYPE_LENGTH),
  id: messageIdSchema,
  protocol_version: protocolVersionSchema,
  content: z.unknown(),
});

const createMessageSchema = <
  Type extends UpMessageType | DownMessageType,
  Content extends z.ZodType,
>(
  type: Type,
  content: Content,
) =>
  z.object({
    type: z.literal(type),
    id: messageIdSchema,
    /** The version of the sender. In `hello`, the version of the handshake. */
    protocol_version: protocolVersionSchema,
    content,
  });

const helloContentSchema = z.object({
  /**
   * The connection token. The first message carries it, because a browser
   * cannot set a header on a WebSocket request, and a token in the URL goes
   * into the access logs.
   */
  token: connectionTokenSchema,
  /** The relay refuses an id that is different from the id in the token */
  runtime_id: runtimeIdSchema,
  runtime_kind: z.enum(RuntimeKind),
  runtime_version: runtimeVersionSchema,
});

export const announceContentSchema = z.object({
  /**
   * The connectors that can read their interface now. A connector without
   * access (for example a log file connector without the permission for the
   * folder) is not in the list.
   */
  connectors: z
    .array(
      z.object({
        id: z.enum(ConnectorId),
        version: versionSchema,
        /**
         * Empty for a connector whose capabilities the relay derives from its
         * uploads (the gRPC connector): the catalog gives them
         */
        capabilities: z
          .array(
            z.object({ id: catalogCapabilityIdSchema, version: versionSchema }),
          )
          .max(MAXIMUM_ANNOUNCED_CAPABILITIES),
      }),
    )
    .max(MAXIMUM_ANNOUNCED_CONNECTORS),
  /** A summary of the local access layer, for the sharing popover and the control UIs */
  local_access_layer: z.object({
    /** The switches of the capabilities that a connector announces */
    capability_rules: z
      .array(
        z.object({
          capability_id: catalogCapabilityIdSchema,
          /** The capability leaves the machine */
          is_on: z.boolean(),
          /** Only a part leaves the machine, for example some log entry types */
          is_filtered: z.boolean(),
        }),
      )
      .max(MAXIMUM_ANNOUNCED_CAPABILITIES),
    /**
     * The switches of the connectors that announce no capabilities: one
     * switch for all capabilities of the connector in the catalog
     */
    connector_rules: z
      .array(
        z.object({
          connector_id: z.enum(ConnectorId),
          /** The data of the connector leaves the machine */
          is_on: z.boolean(),
        }),
      )
      .max(MAXIMUM_ANNOUNCED_CONNECTORS),
    /**
     * Protocol 6: the switches of the action capabilities. The runtime
     * applies the requests of a capability only while its rule is on. An
     * announcement of protocol 5 has no rules: then no action is on.
     */
    action_rules: z
      .array(
        z.object({
          capability_id: z.enum(ACTION_CAPABILITY_IDS),
          /** The runtime applies the requests of the capability */
          is_on: z.boolean(),
        }),
      )
      .max(MAXIMUM_ANNOUNCED_CAPABILITIES)
      .default([]),
  }),
});

export type AnnounceContent = z.infer<typeof announceContentSchema>;

/**
 * One line of `log_entries`. The runtime sends no hash: the relay must
 * calculate the hash from the line itself, because the runtime controls the
 * input. The runtime can calculate the same hash with the shared rule, for
 * example to remove duplicates in its own view.
 */
const logEntrySchema = z.object({
  /**
   * Also a retired type (see `RETIRED_LOG_ANALYZER_ENTRY_TYPES`): a runtime of
   * an older release still sends it, and a refusal closes its connection.
   */
  type: z.enum(LogAnalyzerEntryType),
  /**
   * The full text that the pattern matched, with the IP marker. It can span
   * two lines of the log file.
   */
  raw_line: z.string().min(1).max(LOG_ENTRIES_CAPABILITY.maximumRawLineLength),
  /**
   * The time of the observation. The relay uses the time of the raw line
   * when the pattern has one (see `takesTimeOfPrecedingLine`).
   */
  event_at: timeSchema,
  /** The number of the line in its log file. The first line has the number 1. */
  line_number: z.int32().min(1),
  /**
   * The game environment from the header of the log file of the line, for
   * example `LIVE` or `PTU` (see `readLogFileHeader`). Null: the header has
   * no valid value.
   */
  game_environment: gameEnvironmentSchema.nullable(),
  /**
   * The build number from the header of the log file of the line, for
   * example `13220821`. Null: the header has no valid value.
   */
  game_build: gameBuildSchema.nullable(),
});

const logEntriesBatchSchema = z.object({
  capability_id: z.literal(CapabilityId.LogEntries),
  capability_version: z.literal(LOG_ENTRIES_CAPABILITY.version),
  connector_id: z.enum(ConnectorId),
  connector_version: versionSchema,
  entries: z
    .array(logEntrySchema)
    .min(1)
    .max(LOG_ENTRIES_CAPABILITY.maximumEntriesPerBatch),
});

/**
 * One batch of one feed capability. A new capability is a new option. The
 * relay accepts only the current version of each capability. To accept two
 * versions of a capability, make an inner discriminated union on
 * `capability_version`.
 */
export const feedEntriesContentSchema = z.discriminatedUnion("capability_id", [
  logEntriesBatchSchema,
]);

export type FeedEntriesContent = z.infer<typeof feedEntriesContentSchema>;

/** The capability and the connector of a batch, with their versions */
export type FeedEntriesSource = Omit<FeedEntriesContent, "entries">;

/** The connector and the capability of a feed batch with their versions */
export interface CapabilitySource {
  readonly connector_id: ConnectorId;
  readonly connector_version: number;
  readonly capability_id: CapabilityId;
  readonly capability_version: number;
}

/**
 * The connector, the capability and both versions of the source are in the
 * announcement. The relay refuses an upload of a source that the runtime did
 * not announce, thus the runtime sends only these uploads.
 */
export const isCapabilitySourceAnnounced = (
  announcement: AnnounceContent,
  source: CapabilitySource,
) =>
  announcement.connectors.some(
    (connector) =>
      connector.id === source.connector_id &&
      connector.version === source.connector_version &&
      connector.capabilities.some(
        (capability) =>
          capability.id === source.capability_id &&
          capability.version === source.capability_version,
      ),
  );

/**
 * The connector with the version is in the announcement. The relay refuses a
 * frame batch of a connector that the runtime did not announce.
 */
export const isConnectorAnnounced = (
  announcement: AnnounceContent,
  connectorId: ConnectorId,
  connectorVersion: number,
) =>
  announcement.connectors.some(
    (connector) =>
      connector.id === connectorId && connector.version === connectorVersion,
  );

/**
 * The runtime of the announcement applies the requests of the action
 * capability: its action rule is on. The relay sends an `action_request`
 * only to such a runtime, and only on a connection of the protocol version
 * `ACTIONS_PROTOCOL_VERSION` or higher.
 */
export const isActionRuleOn = (
  announcement: AnnounceContent,
  capabilityId: ActionCapabilityId,
) =>
  announcement.local_access_layer.action_rules.some(
    (rule) => rule.capability_id === capabilityId && rule.is_on,
  );

/**
 * The Base64 text of the longest frame. `GRPC_CONNECTOR.maximumFrameBytes`
 * is a multiple of 3, thus this limit gives exactly the limit of the bytes.
 */
const MAXIMUM_GRPC_FRAME_BASE64_LENGTH =
  (GRPC_CONNECTOR.maximumFrameBytes / 3) * 4;

/** The source and the game context of the frames of one message */
export const grpcFrameContextSchema = z.object({
  connector_id: z.literal(ConnectorId.Grpc),
  connector_version: versionSchema,
  /**
   * The name of the folder of the game environment, for example `LIVE`. Null
   * when the connector does not know it.
   */
  game_environment: gameEnvironmentSchema.nullable(),
  /**
   * The build number of the game, for example `13220821`. Null when the
   * connector does not know it.
   */
  game_build: gameBuildSchema.nullable(),
  /**
   * `Version` of `build_manifest.id`, for example `4.10.201.48085`. Null when
   * the connector does not know it.
   */
  game_version: gameVersionSchema.nullable(),
});

/**
 * Up to protocol 6: the frames of `TelemetryStream` of the gRPC interface
 * that the gRPC connector received in approximately one second, and the game
 * context of the frames. The relay selects the mapping of the frames with
 * the game version (see `grpcFrameMappings.ts`). Without a mapping (for
 * example without a game version), a batch gives no values of the states:
 * the relay only stores the frames.
 */
export const grpcFramesContentSchema = grpcFrameContextSchema.extend({
  /** In the order of their arrival */
  frames: z
    .array(
      z.object({
        /**
         * The time of the arrival at the connector. The frames contain no
         * time.
         */
        observed_at: timeSchema,
        /**
         * The protobuf message in Base64, without the 5 bytes of the gRPC
         * framing. An empty text is a message without fields.
         */
        bytes: z.base64().max(MAXIMUM_GRPC_FRAME_BASE64_LENGTH),
      }),
    )
    .min(1)
    .max(GRPC_CONNECTOR.maximumFramesPerBatch),
});

export type GrpcFramesContent = z.infer<typeof grpcFramesContentSchema>;

/**
 * The Base64 text of the largest block.
 * `GRPC_CONNECTOR.maximumBlockBytes` is a multiple of 3, thus this limit
 * gives exactly the limit of the bytes.
 */
const MAXIMUM_GRPC_FRAME_BLOCK_BASE64_LENGTH =
  (GRPC_CONNECTOR.maximumBlockBytes / 3) * 4;

/**
 * The history lane: the frames of `TelemetryStream` since the last block, as
 * one compressed block (see `grpcFrameBlock.ts`). The connector leaves out
 * each frame that is the same as the
 * frame before it. While it receives only such frames, it sends a block
 * without frames after `GRPC_CONNECTOR.unchangedIntervalMilliseconds`. Thus
 * the relay can tell an unchanged game from a closed game: the connector
 * received frames without a pause from `started_at` to `observed_until`. A
 * pause above the stale time of the states starts a new block.
 *
 * Without a connection, the connector keeps the blocks of the last
 * `GRPC_CONNECTOR.bufferMilliseconds` in its memory, and sends them after the
 * reconnect, the oldest first.
 */
export const grpcFrameBlockDescriptionSchema = grpcFrameContextSchema.extend({
  /**
   * The connector makes a new id for each call of `TelemetryStream`, and
   * when it removes frames that the owner did not permit to upload
   */
  stream_id: z.uuid(),
  /**
   * The number of the first frame of the block in its stream, from 0. The
   * number of the next frame for a block without frames. A resend has the
   * same number, thus the relay stores each frame once. A block after a gap
   * in the numbers tells that the connector dropped frames.
   */
  first_sequence: z.int().min(0),
  frame_count: z.int32().min(0).max(GRPC_CONNECTOR.maximumFramesPerBlock),
  /**
   * The time of the arrival of the first frame at the connector. Without
   * frames, the time of the first repeated frame after the last block.
   */
  started_at: timeSchema,
  /**
   * The time of the arrival of the last frame, also of a frame that is the
   * same as the frame before it
   */
  observed_until: timeSchema,
  /**
   * The time of the upload on the clock of the machine. The relay moves the
   * other times to its own clock with it.
   */
  sent_at: timeSchema,
});

export type GrpcFrameBlockDescription = z.infer<
  typeof grpcFrameBlockDescriptionSchema
>;

/** Only protocol 7: the block in the text message */
export const grpcFrameBlockContentSchema = grpcFrameBlockDescriptionSchema
  .extend({
    /** The block in Base64. An empty text without frames. */
    frames: z.base64().max(MAXIMUM_GRPC_FRAME_BLOCK_BASE64_LENGTH),
  })
  .refine(
    ({ frame_count, frames }) => (frame_count === 0) === (frames === ""),
    { error: "A block has bytes exactly when it has frames" },
  );

export type GrpcFrameBlockContent = z.infer<typeof grpcFrameBlockContentSchema>;

/**
 * The keys of the own entries of a feed capability whose time of the
 * observation is in the time window, for the entries that the relay already
 * has (decision 34). The keys contain the entries of the accepted batches
 * that the runtime sent before the request.
 */
const feedEntryKeysRequestContentSchema = z.object({
  capability_id: z.literal(CapabilityId.LogEntries),
  /** The start of the time window */
  start: timeSchema,
  /** The end of the time window. Exclusive. */
  end: timeSchema,
  /** The `next_page_cursor` of the previous page. Absent for the first page. */
  page_cursor: feedEntryKeySchema.optional(),
});

/** The results of an action request (see "Action lifecycle" of the concept) */
export enum ActionResult {
  /** The connector applied the action */
  Applied = "applied",
  /** The relay or the runtime refused the request, for example the local access layer */
  Refused = "refused",
  /** No runtime of the owner is online and applies the action. Only the relay gives it. */
  Unavailable = "unavailable",
  /** The time to live ended before the runtime could apply the action */
  Expired = "expired",
  /** The connector tried to apply the action, but the game client did not accept it */
  Failed = "failed",
}

/** The results that a runtime sends. `unavailable` comes only from the relay. */
export const RUNTIME_ACTION_RESULTS = [
  ActionResult.Applied,
  ActionResult.Refused,
  ActionResult.Expired,
  ActionResult.Failed,
] as const;

/**
 * The reason of a result other than `applied`, in snake_case, for example
 * `rate_limited` (a status of the game) or `actions_off` (the local access
 * layer). The list of the reasons is in
 * `docs/architecture/remote-control-program/README.md#action-lifecycle`.
 */
export const actionResultReasonSchema = z.string().regex(/^[a-z0-9_]{1,64}$/);

export const actionRequestContentSchema = z.object({
  /** A new id for each request. The result names it. */
  request_id: messageIdSchema,
  capability_id: z.literal(CapabilityId.GameActions),
  capability_version: z.literal(GAME_ACTIONS_CAPABILITY.version),
  /** One name of `GAME_ACTIONS` */
  action_name: gameActionNameSchema,
  /** Null, or the hold time of a holdable action */
  hold_milliseconds: z
    .int32()
    .min(1)
    .max(GAME_ACTIONS_CAPABILITY.maximumHoldMilliseconds)
    .nullable(),
  /**
   * The runtime does not apply the request after this time from its arrival
   * (result `expired`)
   */
  time_to_live_milliseconds: z
    .int32()
    .min(1)
    .max(GAME_ACTIONS_CAPABILITY.timeToLiveMilliseconds),
});

export type ActionRequestContent = z.infer<typeof actionRequestContentSchema>;

export const actionResultContentSchema = z.object({
  /** The `request_id` of the `action_request` */
  request_id: messageIdSchema,
  result: z.enum(RUNTIME_ACTION_RESULTS),
  /** Null for `applied` */
  reason: actionResultReasonSchema.nullable(),
});

export type ActionResultContent = z.infer<typeof actionResultContentSchema>;

export type FeedEntryKeysRequestContent = z.infer<
  typeof feedEntryKeysRequestContentSchema
>;

/**
 * The limits of the interval of the live lane. They protect the runtime from
 * a wrong value.
 */
const MINIMUM_LIVE_INTERVAL_MILLISECONDS = 100;
const MAXIMUM_LIVE_INTERVAL_MILLISECONDS = 10_000;

/**
 * Protocol 8: the relay needs the live lane of the gRPC connector, because a
 * viewer watches the states of the owner. The live lane is off at the start
 * of each connection.
 */
export const liveLaneContentSchema = z.object({
  /**
   * The runtime sends a maximum of one `grpc_live_frames` message in this
   * interval. Null: the live lane is off.
   */
  interval_milliseconds: z
    .int32()
    .min(MINIMUM_LIVE_INTERVAL_MILLISECONDS)
    .max(MAXIMUM_LIVE_INTERVAL_MILLISECONDS)
    .nullable(),
});

export type LiveLaneContent = z.infer<typeof liveLaneContentSchema>;

const closeReasonContentSchema = z.object({
  reason: z.enum(RelayCloseReason),
});

export const upMessageSchema = z.discriminatedUnion("type", [
  createMessageSchema(UpMessageType.Hello, helloContentSchema),
  createMessageSchema(UpMessageType.Announce, announceContentSchema),
  /** The relay renews the lease of the presence */
  createMessageSchema(UpMessageType.Heartbeat, z.object({})),
  createMessageSchema(
    UpMessageType.TokenRenewal,
    z.object({ token: connectionTokenSchema }),
  ),
  createMessageSchema(UpMessageType.FeedEntries, feedEntriesContentSchema),
  createMessageSchema(
    UpMessageType.FeedEntryKeysRequest,
    feedEntryKeysRequestContentSchema,
  ),
  createMessageSchema(UpMessageType.GrpcFrames, grpcFramesContentSchema),
  createMessageSchema(
    UpMessageType.GrpcFrameBlock,
    grpcFrameBlockContentSchema,
  ),
  createMessageSchema(UpMessageType.ActionResult, actionResultContentSchema),
]);

export const downMessageSchema = z.discriminatedUnion("type", [
  createMessageSchema(DownMessageType.Welcome, z.object({})),
  /** The relay closes the connection with the code of the reason after it */
  createMessageSchema(DownMessageType.Refusal, closeReasonContentSchema),
  createMessageSchema(
    DownMessageType.Acknowledgement,
    z.discriminatedUnion("result", [
      z.object({
        message_id: messageIdSchema,
        result: z.literal(AcknowledgementResult.Accepted),
        /** For `feed_entries`: the entries that the relay did not have before */
        new_entry_count: z.int32().min(0).optional(),
      }),
      z.object({
        message_id: messageIdSchema,
        result: z.literal(AcknowledgementResult.Refused),
        error_code: z.enum(AcknowledgementErrorCode),
      }),
    ]),
  ),
  /**
   * The relay sends it right before it closes the connection with the code
   * of the reason. A proxy can change the close code (for example to 1006),
   * thus the runtime prefers the reason of this message.
   */
  createMessageSchema(DownMessageType.Close, closeReasonContentSchema),
  /** The answer to an accepted `feed_entry_keys_request` */
  createMessageSchema(
    DownMessageType.FeedEntryKeys,
    z.object({
      /** The id of the `feed_entry_keys_request` */
      message_id: messageIdSchema,
      /** In ascending order */
      keys: z
        .array(feedEntryKeySchema)
        .max(RELAY_LIMITS.maximumFeedEntryKeysPerPage),
      /** The `page_cursor` of the next page. Null: the last page. */
      next_page_cursor: feedEntryKeySchema.nullable(),
    }),
  ),
  createMessageSchema(
    DownMessageType.ActionRequest,
    actionRequestContentSchema,
  ),
  createMessageSchema(DownMessageType.LiveLane, liveLaneContentSchema),
]);

export type UpMessage = z.infer<typeof upMessageSchema>;
export type DownMessage = z.infer<typeof downMessageSchema>;

export type UpMessageOfType<Type extends UpMessageType> = Extract<
  UpMessage,
  { readonly type: Type }
>;

export type DownMessageOfType<Type extends DownMessageType> = Extract<
  DownMessage,
  { readonly type: Type }
>;

/** Wraps the content into an envelope with a new message id */
export const createUpMessage = <Type extends UpMessageType>(
  type: Type,
  content: UpMessageOfType<Type>["content"],
) =>
  ({
    type,
    id: crypto.randomUUID(),
    protocol_version: RELAY_PROTOCOL_VERSION,
    content,
  }) as UpMessageOfType<Type>;

/** Wraps the content into an envelope with a new message id */
export const createDownMessage = <Type extends DownMessageType>(
  type: Type,
  content: DownMessageOfType<Type>["content"],
) =>
  ({
    type,
    id: crypto.randomUUID(),
    protocol_version: RELAY_PROTOCOL_VERSION,
    content,
  }) as DownMessageOfType<Type>;

export enum RelayMessageParseProblem {
  /** A binary message without a complete header */
  BinaryFormatNotValid = "binary_format_not_valid",
  NotJson = "not_json",
  EnvelopeNotValid = "envelope_not_valid",
  UnknownType = "unknown_type",
  ContentNotValid = "content_not_valid",
}

export type RelayMessageParseResult<Message> =
  | { readonly success: true; readonly message: Message }
  | {
      readonly success: false;
      readonly problem: RelayMessageParseProblem;
      /**
       * The id of a message with a valid envelope, thus the relay can refuse
       * it with an `ack`
       */
      readonly messageId: string | null;
      /**
       * The protocol version of a message with a valid envelope, thus the
       * relay can refuse a `hello` of a newer version that it cannot read
       * with `protocol_version_too_new`
       */
      readonly protocolVersion: number | null;
    };

const parseMessage = <Message>(
  text: string,
  schema: z.ZodType<Message>,
  messageTypes: ReadonlySet<string>,
): RelayMessageParseResult<Message> => {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return {
      success: false,
      problem: RelayMessageParseProblem.NotJson,
      messageId: null,
      protocolVersion: null,
    };
  }

  const envelope = envelopeSchema.safeParse(value);
  if (!envelope.success)
    return {
      success: false,
      problem: RelayMessageParseProblem.EnvelopeNotValid,
      messageId: null,
      protocolVersion: null,
    };

  if (!messageTypes.has(envelope.data.type))
    return {
      success: false,
      problem: RelayMessageParseProblem.UnknownType,
      messageId: envelope.data.id,
      protocolVersion: envelope.data.protocol_version,
    };

  const message = schema.safeParse(value);
  if (!message.success)
    return {
      success: false,
      problem: RelayMessageParseProblem.ContentNotValid,
      messageId: envelope.data.id,
      protocolVersion: envelope.data.protocol_version,
    };

  return { success: true, message: message.data };
};

const UP_MESSAGE_TYPES: ReadonlySet<string> = new Set(
  Object.values(UpMessageType),
);

const DOWN_MESSAGE_TYPES: ReadonlySet<string> = new Set(
  Object.values(DownMessageType),
);

/**
 * Reads the text of one WebSocket message of a runtime. The relay service
 * limits the size of the text before (`RELAY_LIMITS.maximumMessageBytes`).
 */
export const parseUpMessage = (text: string) =>
  parseMessage(text, upMessageSchema, UP_MESSAGE_TYPES);

/** Reads the text of one WebSocket message of the relay */
export const parseDownMessage = (text: string) =>
  parseMessage(text, downMessageSchema, DOWN_MESSAGE_TYPES);
