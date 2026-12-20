import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { zstdDecompressSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import {
  getOldestLogAnalyzerEntryVersion,
  toLogAnalyzerEntryType,
} from "../logAnalyzer/logAnalyzerEntries.js";
import {
  createBinaryUpMessage,
  parseBinaryUpMessage,
  type BinaryUpMessageHeader,
} from "./binaryUpMessages.js";
import { CAPABILITY_CATALOG, CapabilityId, GRPC_CONNECTOR } from "./catalog.js";
import { connectionTokenAnswerSchema } from "./connectionTokenAnswer.js";
import { packGrpcFrames, unpackGrpcFrames } from "./grpcFrameBlock.js";
import { findGrpcFrameMapping, mapGrpcFrame } from "./grpcFrameMappings.js";
import { containsIpAddress, replaceIpAddresses } from "./ipAddressMarker.js";
import { createLogEntryHash } from "./logEntryHash.js";
import { readLogFileHeader } from "./logFileHeader.js";
import { downMessageSchema, upMessageSchema } from "./protocol.js";

/**
 * The shared test data of the TypeScript and the Rust implementations, in the
 * root of the repository (see its `README.md`). The tests compare with it and
 * never write it.
 */
const FIXTURES = join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "..",
  "remote-control-program-fixtures",
);

const readJson = async <Value>(path: string) =>
  JSON.parse(
    await readFile(join(FIXTURES, path), { encoding: "utf8" }),
  ) as Value;

/** The fields of `ip-address-rule.json` of the export that the test applies */
interface IpRule {
  readonly patterns: readonly { readonly source: string }[];
  readonly passes_per_pattern: number;
}

interface IpCase {
  readonly description: string;
  readonly input: string;
  readonly output: string;
  readonly input_contains_ip_address: boolean;
  readonly output_contains_ip_address: boolean;
}

interface HashCase {
  readonly description: string;
  readonly type: string;
  readonly oldest_type: string;
  readonly raw_line_with_marker: string;
  readonly hash: string;
}

interface LogFileHeaderCase {
  readonly description: string;
  readonly lines: readonly string[];
  readonly game_environment: string | null;
  readonly game_build: string | null;
}

/** `log-file-header.json` of the export of the shared definitions */
interface LogFileHeaderRule {
  readonly line_count: number;
  readonly fields: readonly {
    readonly field: string;
    readonly source: string;
    readonly flags: string;
    readonly value_source: string;
    readonly maximum_value_length: number;
  }[];
}

const ipRule = await readJson<IpRule>(
  "../remote-control-program-definitions/ip-address-rule.json",
);
const { cases: ipCases } = await readJson<{
  readonly cases: readonly IpCase[];
}>("ip-address-marker/cases.json");
const { cases: hashCases } = await readJson<{
  readonly cases: readonly HashCase[];
}>("log-entry-hash/cases.json");
const { cases: logFileHeaderCases } = await readJson<{
  readonly cases: readonly LogFileHeaderCase[];
}>("log-file-header/cases.json");
const logFileHeaderRule = await readJson<LogFileHeaderRule>(
  "../remote-control-program-definitions/log-file-header.json",
);

enum MessageDirection {
  Up = "up",
  Down = "down",
}

interface ProtocolMessageCase {
  readonly description: string;
  readonly direction: MessageDirection;
  readonly valid: boolean;
  readonly message: unknown;
}

/** One frame of `TelemetryStream` with the values of the states of the frame */
interface GrpcFrameCase {
  readonly description: string;
  /** The protobuf message in Base64 */
  readonly frame: string;
  readonly expected: Readonly<Record<string, unknown>>;
  /** What the frame tells about the tracked contract (only in `cases-5.0.json`) */
  readonly tracked_contract_in_frame?: string;
  /** The last life event of the frame, or null (only in `cases-5.0.json`) */
  readonly life_event_in_frame?: number | null;
}

interface GrpcFrameCasesFile {
  /** The game version of the frames */
  readonly game_version: string;
  /** The version of the mapping of the expected values */
  readonly mapping_version: number;
  /** The capability versions of the expected values */
  readonly capability_versions: Readonly<Record<string, number>>;
  readonly cases: GrpcFrameCase[];
}

/** The frames of LIVE 4.10.3 with the values of the retired mapping version 1 */
const { game_version: live4103GameVersion } =
  await readJson<GrpcFrameCasesFile>("grpc-frames/cases.json");

const {
  game_version: grpcFrameGameVersion,
  mapping_version: grpcFrameMappingVersion,
  capability_versions: grpcFrameCapabilityVersions,
  cases: grpcFrameCases,
} = await readJson<GrpcFrameCasesFile>("grpc-frames/cases-5.0.json");

const { cases: protocolMessageCases } = await readJson<{
  readonly cases: readonly ProtocolMessageCase[];
}>("protocol-messages/cases.json");

const { cases: binaryMessageCases } = await readJson<{
  readonly cases: readonly {
    readonly description: string;
    readonly valid: boolean;
    /** The full message in Base64 */
    readonly message: string;
    /** Null for a message that is not valid */
    readonly header: BinaryUpMessageHeader | null;
    readonly frames: string | null;
  }[];
}>("binary-messages/cases.json");

const { cases: connectionTokenAnswerCases } = await readJson<{
  readonly cases: readonly {
    readonly description: string;
    readonly answer: unknown;
  }[];
}>("connection-token-answers/cases.json");

const { cases: grpcFrameBlockCases } = await readJson<{
  readonly cases: readonly {
    readonly description: string;
    readonly frames: readonly {
      readonly offset_milliseconds: number;
      readonly bytes: string;
    }[];
    readonly packed: string;
    readonly block: string;
  }[];
}>("grpc-frame-blocks/cases.json");

/**
 * The replacement of the IP rule in the syntax of JavaScript. The export has
 * only the replacement for Rust.
 */
const IP_RULE_REPLACEMENT_FOR_JAVASCRIPT = "$1IP_REDACTED$2";

/**
 * Applies `ip-address-rule.json` of the export like a different engine, as
 * the `README.md` of the shared test data tells. Thus the export alone gives
 * the expected results.
 */
const applyIpRuleOfExport = (line: string) => {
  let result = line;
  for (const { source } of ipRule.patterns) {
    const regex = new RegExp(source, "g");
    for (let pass = 0; pass < ipRule.passes_per_pattern; pass += 1) {
      result = result.replace(regex, IP_RULE_REPLACEMENT_FOR_JAVASCRIPT);
    }
  }
  return result;
};

describe("the IP rule", () => {
  test.each(ipCases)(
    "$description",
    ({
      input,
      output,
      input_contains_ip_address,
      output_contains_ip_address,
    }) => {
      expect(replaceIpAddresses(input)).toBe(output);
      expect(applyIpRuleOfExport(input)).toBe(output);
      expect(containsIpAddress(input)).toBe(input_contains_ip_address);
      expect(containsIpAddress(output)).toBe(output_contains_ip_address);
    },
  );
});

/**
 * Applies `log-file-header.json` of the export like a different engine, as
 * the `README.md` of the export tells. Thus the export alone gives the
 * expected results.
 */
const applyLogFileHeaderRuleOfExport = (lines: readonly string[]) =>
  Object.fromEntries(
    logFileHeaderRule.fields.map(
      ({ field, source, flags, value_source, maximum_value_length }) => {
        const value = lines
          .slice(0, logFileHeaderRule.line_count)
          .map((line) => line.replace(/\r$/, ""))
          .map((line) => new RegExp(source, flags).exec(line)?.groups?.value)
          .find(
            (candidate) =>
              candidate !== undefined &&
              candidate.length <= maximum_value_length &&
              new RegExp(value_source).test(candidate),
          );

        return [field, value ?? null];
      },
    ),
  );

describe("readLogFileHeader", () => {
  test.each(logFileHeaderCases)(
    "$description",
    ({ lines, game_environment, game_build }) => {
      expect(readLogFileHeader(lines.join("\n"))).toEqual({
        gameEnvironment: game_environment,
        gameBuild: game_build,
      });
      expect(applyLogFileHeaderRuleOfExport(lines)).toEqual({
        game_environment,
        game_build,
      });
    },
  );
});

describe("createLogEntryHash", () => {
  test.each(hashCases)(
    "$description",
    async ({ type, oldest_type, raw_line_with_marker, hash }) => {
      const entryType = toLogAnalyzerEntryType(type);
      if (!entryType) throw new Error(`Unknown type ${type}`);

      expect(getOldestLogAnalyzerEntryVersion(entryType)).toBe(oldest_type);
      await expect(
        createLogEntryHash(entryType, raw_line_with_marker),
      ).resolves.toBe(hash);
    },
  );
});

describe("the protocol messages", () => {
  test.each(protocolMessageCases)(
    "$direction: $description",
    ({ direction, valid, message }) => {
      const schema =
        direction === MessageDirection.Up ? upMessageSchema : downMessageSchema;

      expect(schema.safeParse(message).success).toBe(valid);
    },
  );
});

describe("the binary messages", () => {
  test.each(binaryMessageCases)(
    "$description",
    ({ valid, message, header, frames }) => {
      const messageBytes = Uint8Array.from(Buffer.from(message, "base64"));
      const result = parseBinaryUpMessage(messageBytes);
      expect(result.success).toBe(valid);
      if (!result.success || header === null || frames === null) return;

      const frameBytes = Uint8Array.from(Buffer.from(frames, "base64"));
      const { frames: parsedFrames, ...parsedHeader } = result.message;
      expect(parsedHeader).toEqual(header);
      expect(parsedFrames).toEqual(frameBytes);
      expect(
        parseBinaryUpMessage(createBinaryUpMessage(header, frameBytes)),
      ).toEqual(result);
    },
  );
});

describe("the blocks of gRPC frames", () => {
  test.each(grpcFrameBlockCases)(
    "$description",
    ({ frames, packed, block }) => {
      const blockFrames = frames.map(({ offset_milliseconds, bytes }) => ({
        offsetMilliseconds: offset_milliseconds,
        bytes: Uint8Array.from(Buffer.from(bytes, "base64")),
      }));

      expect(Buffer.from(packGrpcFrames(blockFrames)).toString("base64")).toBe(
        packed,
      );
      expect(
        unpackGrpcFrames(
          zstdDecompressSync(Buffer.from(block, "base64")),
          frames.length,
        ),
      ).toEqual(blockFrames);
    },
  );

  test("refuses a block that ends inside of a frame or has too many frames", () => {
    const packed = packGrpcFrames([
      { offsetMilliseconds: 0, bytes: Uint8Array.from([1, 2, 3]) },
    ]);

    expect(() => unpackGrpcFrames(packed.subarray(0, 5), 1)).toThrow("header");
    expect(() => unpackGrpcFrames(packed.subarray(0, 10), 1)).toThrow(
      "message",
    );
    expect(() => unpackGrpcFrames(packed, 0)).toThrow("too many");
  });
});

describe("the answers of the connection token route", () => {
  // The schema removes an unknown field, thus the comparison also finds a field of a case that the schema does not have
  test.each(connectionTokenAnswerCases)("$description", ({ answer }) => {
    expect(connectionTokenAnswerSchema.parse(answer)).toEqual(answer);
  });
});

test("no mapping applies to the frames of LIVE 4.10.3: mapping version 1 is retired", () => {
  expect(findGrpcFrameMapping(live4103GameVersion)).toBeNull();
});

describe("the mapping of the gRPC frames of 5.0", () => {
  const mapping = findGrpcFrameMapping(grpcFrameGameVersion);

  test("of the game version of the recordings has the version of the expected values", () => {
    expect(mapping?.version).toBe(grpcFrameMappingVersion);
  });

  test("gives the current capability versions of the catalog", () => {
    expect(grpcFrameCapabilityVersions).toEqual(
      Object.fromEntries(
        GRPC_CONNECTOR.capabilityIds.map((capabilityId) => [
          capabilityId,
          CAPABILITY_CATALOG[capabilityId].version,
        ]),
      ),
    );
  });

  test.each(grpcFrameCases)(
    "$description",
    ({ frame, expected, tracked_contract_in_frame, life_event_in_frame }) => {
      if (!mapping) throw new Error("No mapping of the game version");

      expect(mapGrpcFrame(mapping, Buffer.from(frame, "base64"))).toEqual({
        success: true,
        values: Object.entries(expected).map(([capabilityId, value]) => ({
          capability_id: capabilityId,
          capability_version: grpcFrameCapabilityVersions[capabilityId],
          value,
        })),
        refusedFields: [],
        trackedContract: tracked_contract_in_frame,
        lifeEvent: life_event_in_frame,
        hasPlayer: CapabilityId.PlayerStatus in expected,
      });
    },
  );
});
