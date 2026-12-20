import { expect, test } from "vitest";
import { LogAnalyzerEntryType } from "../logAnalyzer/logAnalyzerEntries.js";
import {
  BinaryUpMessageType,
  createBinaryUpMessage,
  parseBinaryUpMessage,
} from "./binaryUpMessages.js";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  GRPC_CONNECTOR,
  LOG_ENTRIES_CAPABILITY,
  RELAY_LIMITS,
} from "./catalog.js";
import {
  MAXIMUM_GAME_BUILD_LENGTH,
  MAXIMUM_GAME_ENVIRONMENT_LENGTH,
  MAXIMUM_GAME_VERSION_LENGTH,
} from "./logFileHeader.js";
import {
  createDownMessage,
  createUpMessage,
  DownMessageType,
  parseDownMessage,
  parseUpMessage,
  RELAY_PROTOCOL_VERSION,
  RelayMessageParseProblem,
  UpMessageType,
} from "./protocol.js";

/** The longest values of the game context */
const GAME_ENVIRONMENT = "A".repeat(MAXIMUM_GAME_ENVIRONMENT_LENGTH);
const GAME_BUILD = "1".repeat(MAXIMUM_GAME_BUILD_LENGTH);
const GAME_VERSION = `1.${"1".repeat(MAXIMUM_GAME_VERSION_LENGTH - 2)}`;

const createLogEntriesBatch = (entryCount: number, rawLine: string) =>
  createUpMessage(UpMessageType.FeedEntries, {
    capability_id: CapabilityId.LogEntries,
    capability_version: LOG_ENTRIES_CAPABILITY.version,
    connector_id: ConnectorId.LogFile,
    connector_version: CONNECTOR_CATALOG[ConnectorId.LogFile].version,
    entries: Array.from({ length: entryCount }, (_, index) => ({
      type: LogAnalyzerEntryType.JoinPu,
      raw_line: rawLine,
      event_at: "2026-11-23T20:00:00.000Z",
      line_number: index + 1,
      game_environment: GAME_ENVIRONMENT,
      game_build: GAME_BUILD,
    })),
  });

test("refuses a batch above the limit of the capability, with the id of the message", () => {
  const batch = createLogEntriesBatch(
    LOG_ENTRIES_CAPABILITY.maximumEntriesPerBatch + 1,
    "line",
  );

  expect(parseUpMessage(JSON.stringify(batch))).toEqual({
    success: false,
    problem: RelayMessageParseProblem.ContentNotValid,
    messageId: batch.id,
    protocolVersion: batch.protocol_version,
  });
});

test("refuses an unknown message type", () => {
  const heartbeat = createUpMessage(UpMessageType.Heartbeat, {});

  expect(
    parseUpMessage(JSON.stringify({ ...heartbeat, type: "screen_frames" })),
  ).toEqual({
    success: false,
    problem: RelayMessageParseProblem.UnknownType,
    messageId: heartbeat.id,
    protocolVersion: heartbeat.protocol_version,
  });
});

test("a full batch of the longest log lines and header values fits into one message", () => {
  /** "€" has 3 bytes in UTF-8 */
  const batch = createLogEntriesBatch(
    LOG_ENTRIES_CAPABILITY.maximumEntriesPerBatch,
    "€".repeat(LOG_ENTRIES_CAPABILITY.maximumRawLineLength),
  );
  const text = JSON.stringify(batch);

  expect(parseUpMessage(text).success).toBe(true);
  expect(new TextEncoder().encode(text).byteLength).toBeLessThanOrEqual(
    RELAY_LIMITS.maximumMessageBytes,
  );
});

test("the largest block of frames fits into one message", () => {
  const createBlock = (blockBytes: number) =>
    createBinaryUpMessage(
      {
        type: BinaryUpMessageType.GrpcFrameBlock,
        id: crypto.randomUUID(),
        protocol_version: RELAY_PROTOCOL_VERSION,
        content: {
          connector_id: ConnectorId.Grpc,
          connector_version: GRPC_CONNECTOR.version,
          game_environment: GAME_ENVIRONMENT,
          game_build: GAME_BUILD,
          game_version: GAME_VERSION,
          stream_id: crypto.randomUUID(),
          first_sequence: Number.MAX_SAFE_INTEGER,
          frame_count: GRPC_CONNECTOR.maximumFramesPerBlock,
          started_at: "2026-12-19T10:15:30.250Z",
          observed_until: "2026-12-19T10:15:45.250Z",
          sent_at: "2026-12-19T10:15:45.300Z",
        },
      },
      new Uint8Array(blockBytes),
    );
  const message = createBlock(GRPC_CONNECTOR.maximumBlockBytes);

  expect(parseBinaryUpMessage(message).success).toBe(true);
  expect(message.byteLength).toBeLessThanOrEqual(
    RELAY_LIMITS.maximumMessageBytes,
  );
  expect(
    parseBinaryUpMessage(createBlock(GRPC_CONNECTOR.maximumBlockBytes + 1))
      .success,
  ).toBe(false);
});

test("a full page of keys fits into one message", () => {
  const key = "f".repeat(64);
  const page = createDownMessage(DownMessageType.FeedEntryKeys, {
    message_id: crypto.randomUUID(),
    keys: Array.from(
      { length: RELAY_LIMITS.maximumFeedEntryKeysPerPage },
      () => key,
    ),
    next_page_cursor: key,
  });
  const text = JSON.stringify(page);

  expect(parseDownMessage(text).success).toBe(true);
  expect(new TextEncoder().encode(text).byteLength).toBeLessThanOrEqual(
    RELAY_LIMITS.maximumMessageBytes,
  );
});
