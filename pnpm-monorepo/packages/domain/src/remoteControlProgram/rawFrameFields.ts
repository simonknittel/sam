import { base64Encode, BinaryReader, WireType } from "@bufbuild/protobuf/wire";
import type { GrpcFrameFieldLabel } from "./grpcFrameMapping.js";
import {
  findProtobufField,
  ProtobufFieldType,
  readPackedFloats,
  type ProtobufFieldDefinition,
  type ProtobufMessageDefinition,
} from "./protobufWireFormat.js";

/**
 * A reader of a raw frame of the gRPC interface: it gives each value of the
 * frame with its path, for example for the Game Telemetry Inspector. With
 * the definition of the frames (`frameDefinition` of the mapping of the game
 * version), each known field has its official name and its type tells the
 * kind of a length-delimited field. Without a definition, and for a field
 * that the definition does not know (for example a field of a newer game
 * version), it guesses the kind:
 *
 * 1. No bytes: `empty` (an empty message or an empty text).
 * 2. Valid UTF-8 without control characters: a text. The texts of the game
 *    have no control characters, and the bytes of a message almost always
 *    have one (for example the length of a short field).
 * 3. Bytes that decode as a message: the values of the message.
 * 4. Else: the bytes.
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
  /**
   * The official name of the field with the indexes of the occurrences, for
   * example `weapons.weapons[1].name`. Null for a field that the definition
   * does not know.
   */
  readonly name: string | null;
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

/**
 * Null for bytes that are not valid UTF-8. For a guess, also null for a text
 * with control characters.
 */
const toText = (bytes: Uint8Array, isGuess = true) => {
  try {
    const text = textDecoder.decode(bytes);
    return isGuess && CONTROL_CHARACTER.test(text) ? null : text;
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

/** The name without the indexes of the occurrences, for example `weapons.weapons.name` */
const toFieldName = (name: string) => name.replaceAll(/\[\d+\]/g, "");

const OCCURRENCE_INDEX = /\[(\d+)\]/g;
const LABEL_INDEX_PLACEHOLDER = "[]";

/**
 * The place of a raw field in the values of the states, with the indexes of
 * the occurrences, for example `weapons.weapons[1].name` for
 * `weapons.weapons[1].name` (4.4[1].1). A repeated field with one occurrence
 * has no index in its name: it is the first. Null for a field without a
 * known place.
 */
export const findRawFrameFieldLabel = (
  fieldLabels: Readonly<Record<string, GrpcFrameFieldLabel>>,
  field: Pick<RawFrameField, "name">,
): GrpcFrameFieldLabel | null => {
  if (field.name === null) return null;
  const label = fieldLabels[toFieldName(field.name)];
  if (!label) return null;

  const indexes = [...field.name.matchAll(OCCURRENCE_INDEX)].map(
    (match) => match[1],
  );
  let indexPosition = 0;
  const labelPath = label.path.replaceAll(LABEL_INDEX_PLACEHOLDER, () => {
    const index = indexes[indexPosition] ?? "0";
    indexPosition += 1;
    return `[${index}]`;
  });

  return { capabilityId: label.capabilityId, path: labelPath };
};

/** The place of a field in the frame */
interface FieldPlace {
  readonly path: string;
  /** Null for a field that the definition does not know */
  readonly name: string | null;
}

/** The place of a message and the definition of its fields */
interface MessagePlace extends FieldPlace {
  readonly definition: ProtobufMessageDefinition | null;
}

const joinSegment = (parent: string, segment: string) =>
  parent === "" ? segment : `${parent}.${segment}`;

/** The kind of the bytes of a field without a known type */
const appendGuessedField = (
  bytes: Uint8Array,
  place: FieldPlace,
  depth: number,
  fields: RawFrameField[],
) => {
  if (bytes.length === 0) {
    fields.push({ ...place, kind: RawFrameFieldKind.Empty, value: null });
    return;
  }

  const text = toText(bytes);
  if (text !== null) {
    fields.push({ ...place, kind: RawFrameFieldKind.Text, value: text });
    return;
  }

  const childEntries = depth < MAXIMUM_DEPTH ? tryReadWireEntries(bytes) : null;
  if (childEntries !== null) {
    // The definition does not know the fields of an unknown message
    appendFields(
      childEntries,
      { ...place, definition: null },
      depth + 1,
      fields,
    );
    return;
  }

  fields.push({
    ...place,
    kind: RawFrameFieldKind.Bytes,
    value: base64Encode(bytes),
  });
};

/**
 * The kind of the bytes of a field from its definition. False when the
 * bytes do not match the type: then the kind is a guess.
 */
const appendDefinedField = (
  bytes: Uint8Array,
  place: FieldPlace,
  field: ProtobufFieldDefinition,
  depth: number,
  fields: RawFrameField[],
) => {
  switch (field.type) {
    case ProtobufFieldType.String: {
      const text = toText(bytes, false);
      if (text === null) return false;
      fields.push({ ...place, kind: RawFrameFieldKind.Text, value: text });
      return true;
    }

    case ProtobufFieldType.RepeatedFloat:
      if (bytes.length % 4 !== 0) return false;
      fields.push({
        ...place,
        kind: RawFrameFieldKind.PackedFloats,
        value: readPackedFloats(bytes, place.path),
      });
      return true;

    case ProtobufFieldType.Message:
    case ProtobufFieldType.RepeatedMessage: {
      if (bytes.length === 0) {
        fields.push({ ...place, kind: RawFrameFieldKind.Empty, value: null });
        return true;
      }
      const childEntries =
        depth < MAXIMUM_DEPTH ? tryReadWireEntries(bytes) : null;
      if (childEntries === null) return false;
      appendFields(
        childEntries,
        { ...place, definition: field.message },
        depth + 1,
        fields,
      );
      return true;
    }

    default:
      return false;
  }
};

const appendFields = (
  entries: readonly WireEntry[],
  parent: MessagePlace,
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
    const index =
      (counts.get(entry.fieldNumber) ?? 0) > 1 ? `[${occurrence}]` : "";
    const definedField =
      parent.definition === null || parent.name === null
        ? undefined
        : findProtobufField(parent.definition, entry.fieldNumber);
    const place: FieldPlace = {
      path: joinSegment(parent.path, `${entry.fieldNumber}${index}`),
      name:
        definedField === undefined || parent.name === null
          ? null
          : joinSegment(parent.name, `${definedField[0]}${index}`),
    };

    switch (entry.wireType) {
      case WireType.Varint:
        fields.push({
          ...place,
          kind: RawFrameFieldKind.Varint,
          value: entry.varint ?? "0",
        });
        continue;

      case WireType.Bit32:
        fields.push({
          ...place,
          kind: RawFrameFieldKind.Float,
          value: entry.float ?? 0,
        });
        continue;

      case WireType.Bit64:
        fields.push({
          ...place,
          kind: RawFrameFieldKind.Double,
          value: entry.float ?? 0,
        });
        continue;

      default:
        break;
    }

    const bytes = entry.bytes ?? new Uint8Array();
    if (
      definedField === undefined ||
      !appendDefinedField(bytes, place, definedField[1], depth, fields)
    )
      appendGuessedField(bytes, place, depth, fields);
  }
};

/**
 * All values of a raw frame in the order of the bytes. Throws an error when
 * the frame is not a protobuf message. The message of the error contains no
 * value of the frame.
 *
 * @param frameDefinition The definition of the frames of the game version.
 *   Without it, no field has a name, and the kinds are guesses.
 */
export const readRawFrameFields = (
  frame: Uint8Array,
  frameDefinition: ProtobufMessageDefinition | null = null,
): RawFrameField[] => {
  const fields: RawFrameField[] = [];
  appendFields(
    readWireEntries(frame),
    { path: "", name: "", definition: frameDefinition },
    1,
    fields,
  );
  return fields;
};
