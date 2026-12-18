import { base64Encode, BinaryReader, WireType } from "@bufbuild/protobuf/wire";
import type { GrpcFrameFieldLabel } from "./grpcFrameMapping.js";
import { readPackedFloats } from "./protobufWireFormat.js";

/**
 * A reader of a raw frame of the gRPC interface without definitions: it
 * gives each value of the frame with its path, for example for the Game
 * Telemetry Inspector. The field map of
 * `docs/architecture/remote-control-program/grpc-interface.md` tells the
 * meaning of the paths. Unlike the mappings (`grpcFrameMappings.ts`), it
 * knows no field, thus it guesses the kind of a length-delimited field:
 *
 * 1. Packed floats at a path of `packedFloatPaths` (the field map of the
 *    mapping of the game version names them).
 * 2. No bytes: `empty` (an empty message or an empty text).
 * 3. Valid UTF-8 without control characters: a text. The texts of the game
 *    have no control characters, and the bytes of a message almost always
 *    have one (for example the length of a short field).
 * 4. Bytes that decode as a message: the values of the message.
 * 5. Else: the bytes.
 */

export enum RawFrameFieldKind {
  /** A varint as a decimal integer: an integer, an enum or a flag */
  Varint = "varint",
  /** A 32-bit float (wire type 5) */
  Float = "float",
  /** A 64-bit float (wire type 1) */
  Double = "double",
  Text = "text",
  /** The bytes in Base64 */
  Bytes = "bytes",
  PackedFloats = "packed_floats",
  /** A length-delimited field without bytes: an empty message or text */
  Empty = "empty",
}

export type RawFrameField = {
  /**
   * The field numbers from the frame to the value, for example `3.2.10.1`.
   * A field that occurs more than once in its message has the index of the
   * occurrence (from 0), for example `4.4[1].1` for the name of the second
   * weapon.
   */
  readonly path: string;
} & (
  | {
      readonly kind: RawFrameFieldKind.Varint;
      /** A signed 64-bit integer as a decimal text, thus no precision is lost */
      readonly value: string;
    }
  | {
      readonly kind: RawFrameFieldKind.Float | RawFrameFieldKind.Double;
      readonly value: number;
    }
  | {
      readonly kind: RawFrameFieldKind.Text | RawFrameFieldKind.Bytes;
      readonly value: string;
    }
  | {
      readonly kind: RawFrameFieldKind.PackedFloats;
      readonly value: number[];
    }
  | { readonly kind: RawFrameFieldKind.Empty; readonly value: null }
);

/** Bounds the recursion of a frame with deeply nested bytes */
const MAXIMUM_DEPTH = 32;

/** C0 control characters and DEL. The texts of the game have none. */
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/;

const textDecoder = new TextDecoder("utf-8", { fatal: true });

interface WireEntry {
  readonly fieldNumber: number;
  readonly wireType: WireType;
  readonly varint?: string;
  readonly float?: number;
  readonly bytes?: Uint8Array;
}

/**
 * The fields of one message, in their order. Throws an error when the bytes
 * are not a message without groups.
 */
const readWireEntries = (bytes: Uint8Array) => {
  const reader = new BinaryReader(bytes);
  const entries: WireEntry[] = [];

  while (reader.pos < reader.len) {
    const [fieldNumber, wireType] = reader.tag();
    switch (wireType) {
      case WireType.Varint:
        entries.push({
          fieldNumber,
          wireType,
          varint: String(reader.int64()),
        });
        break;

      case WireType.Bit32:
        entries.push({ fieldNumber, wireType, float: reader.float() });
        break;

      case WireType.Bit64:
        entries.push({ fieldNumber, wireType, float: reader.double() });
        break;

      case WireType.LengthDelimited:
        entries.push({ fieldNumber, wireType, bytes: reader.bytes() });
        break;

      default:
        // The game uses no groups
        throw new Error(`The wire type ${wireType} is not supported`);
    }
  }

  return entries;
};

const toText = (bytes: Uint8Array) => {
  try {
    const text = textDecoder.decode(bytes);
    return CONTROL_CHARACTER.test(text) ? null : text;
  } catch {
    return null;
  }
};

const tryReadWireEntries = (bytes: Uint8Array) => {
  try {
    return readWireEntries(bytes);
  } catch {
    return null;
  }
};

/** The path without the indexes of the occurrences, for example `4.4.1` */
const toFieldMapPath = (path: string) => path.replaceAll(/\[\d+\]/g, "");

const OCCURRENCE_INDEX = /\[(\d+)\]/g;
const LABEL_INDEX_PLACEHOLDER = "[]";

/**
 * The place of a raw field in the values of the states, with the indexes of
 * the occurrences, for example `weapons.weapons[1].name` for `4.4[1].1`. A
 * repeated field with one occurrence has no index in its path: it is the
 * first. Null for a field without a known place.
 */
export const findRawFrameFieldLabel = (
  fieldLabels: Readonly<Record<string, GrpcFrameFieldLabel>>,
  path: string,
): GrpcFrameFieldLabel | null => {
  const label = fieldLabels[toFieldMapPath(path)];
  if (!label) return null;

  const indexes = [...path.matchAll(OCCURRENCE_INDEX)].map((match) => match[1]);
  let indexPosition = 0;
  const labelPath = label.path.replaceAll(LABEL_INDEX_PLACEHOLDER, () => {
    const index = indexes[indexPosition] ?? "0";
    indexPosition += 1;
    return `[${index}]`;
  });

  return { capabilityId: label.capabilityId, path: labelPath };
};

const appendFields = (
  entries: readonly WireEntry[],
  parentPath: string,
  packedFloatPaths: ReadonlySet<string>,
  depth: number,
  fields: RawFrameField[],
) => {
  const counts = new Map<number, number>();
  for (const { fieldNumber } of entries)
    counts.set(fieldNumber, (counts.get(fieldNumber) ?? 0) + 1);
  const occurrences = new Map<number, number>();

  for (const entry of entries) {
    const occurrence = occurrences.get(entry.fieldNumber) ?? 0;
    occurrences.set(entry.fieldNumber, occurrence + 1);
    const segment =
      (counts.get(entry.fieldNumber) ?? 0) > 1
        ? `${entry.fieldNumber}[${occurrence}]`
        : `${entry.fieldNumber}`;
    const path = parentPath === "" ? segment : `${parentPath}.${segment}`;

    switch (entry.wireType) {
      case WireType.Varint:
        fields.push({
          path,
          kind: RawFrameFieldKind.Varint,
          value: entry.varint ?? "0",
        });
        continue;

      case WireType.Bit32:
        fields.push({
          path,
          kind: RawFrameFieldKind.Float,
          value: entry.float ?? 0,
        });
        continue;

      case WireType.Bit64:
        fields.push({
          path,
          kind: RawFrameFieldKind.Double,
          value: entry.float ?? 0,
        });
        continue;

      default:
        break;
    }

    const bytes = entry.bytes ?? new Uint8Array();
    if (packedFloatPaths.has(toFieldMapPath(path)) && bytes.length % 4 === 0) {
      fields.push({
        path,
        kind: RawFrameFieldKind.PackedFloats,
        value: readPackedFloats(bytes, path),
      });
      continue;
    }

    if (bytes.length === 0) {
      fields.push({ path, kind: RawFrameFieldKind.Empty, value: null });
      continue;
    }

    const text = toText(bytes);
    if (text !== null) {
      fields.push({ path, kind: RawFrameFieldKind.Text, value: text });
      continue;
    }

    const childEntries =
      depth < MAXIMUM_DEPTH ? tryReadWireEntries(bytes) : null;
    if (childEntries !== null) {
      appendFields(childEntries, path, packedFloatPaths, depth + 1, fields);
      continue;
    }

    fields.push({
      path,
      kind: RawFrameFieldKind.Bytes,
      value: base64Encode(bytes),
    });
  }
};

/**
 * All values of a raw frame in the order of the bytes. Throws an error when
 * the frame is not a protobuf message. The message of the error contains no
 * value of the frame.
 *
 * @param packedFloatPaths The paths of the field map (without the indexes of
 *   the occurrences) whose bytes are packed floats, for example `3.2.10.2`
 */
export const readRawFrameFields = (
  frame: Uint8Array,
  packedFloatPaths: readonly string[] = [],
): RawFrameField[] => {
  const fields: RawFrameField[] = [];
  appendFields(
    readWireEntries(frame),
    "",
    new Set(packedFloatPaths),
    1,
    fields,
  );
  return fields;
};
