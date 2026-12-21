import {
  fromBinary,
  ScalarType,
  type DescField,
  type DescMessage,
  type MessageShape,
} from "@bufbuild/protobuf";
import { BinaryReader, WireType } from "@bufbuild/protobuf/wire";

/**
 * A strict decoder for the generated schemas of `gameTelemetryProto/`. The
 * decoder of `@bufbuild/protobuf` does not check the wire types: a field with
 * a different wire type (for example after a change of the schema) gives
 * wrong values. Thus a check of the bytes comes first:
 *
 * - A known field with a different wire type is an error.
 * - Packed values that end within a value are an error.
 * - More than `MAXIMUM_REPEATED_ENTRIES` entries of a repeated field in the
 *   frame are an error.
 *
 * The decoder follows the rules of proto3: an absent field has its default
 * value, an absent message and an absent field with `optional` are
 * undefined, and an unknown field is skipped.
 */

/**
 * The entries of one repeated field. The game has a maximum of 64 (the
 * weapons). An empty entry has only 2 bytes, thus a small frame can contain
 * thousands of them.
 */
const MAXIMUM_REPEATED_ENTRIES = 256;

/** The bytes of one value of packed floats */
const FLOAT_BYTES = 4;

/** Undefined: an unknown field */
export const findProtobufField = (
  descriptor: DescMessage,
  fieldNumber: number,
): DescField | undefined =>
  descriptor.fields.find(({ number }) => number === fieldNumber);

/**
 * The values of packed floats. Throws an error when the length is not a
 * multiple of 4.
 */
export const readPackedFloats = (bytes: Uint8Array, path: string) => {
  if (bytes.length % FLOAT_BYTES !== 0)
    throw new Error(
      `The packed floats of the field ${path} have ${bytes.length} bytes, not a multiple of ${FLOAT_BYTES}`,
    );

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Array.from({ length: bytes.length / FLOAT_BYTES }, (_, index) =>
    view.getFloat32(index * FLOAT_BYTES, true),
  );
};

const getScalarWireType = (scalar: ScalarType) => {
  switch (scalar) {
    case ScalarType.DOUBLE:
    case ScalarType.FIXED64:
    case ScalarType.SFIXED64:
      return WireType.Bit64;
    case ScalarType.FLOAT:
    case ScalarType.FIXED32:
    case ScalarType.SFIXED32:
      return WireType.Bit32;
    case ScalarType.STRING:
    case ScalarType.BYTES:
      return WireType.LengthDelimited;
    case ScalarType.INT64:
    case ScalarType.UINT64:
    case ScalarType.INT32:
    case ScalarType.UINT32:
    case ScalarType.SINT32:
    case ScalarType.SINT64:
    case ScalarType.BOOL:
      return WireType.Varint;
    default:
      throw new Error(`Unknown scalar type: ${scalar satisfies never}`);
  }
};

/**
 * The wire types of a field. A repeated number also has the wire type of
 * packed values.
 */
const getWireTypes = (field: DescField): readonly WireType[] => {
  switch (field.fieldKind) {
    case "scalar":
      return [getScalarWireType(field.scalar)];
    case "enum":
      return [WireType.Varint];
    case "message":
    case "map":
      return [WireType.LengthDelimited];
    case "list": {
      const wireType =
        field.listKind === "scalar"
          ? getScalarWireType(field.scalar)
          : field.listKind === "enum"
            ? WireType.Varint
            : WireType.LengthDelimited;
      return wireType === WireType.LengthDelimited
        ? [wireType]
        : [WireType.LengthDelimited, wireType];
    }
    default:
      throw new Error(
        `Unknown field kind: ${JSON.stringify(field satisfies never)}`,
      );
  }
};

/**
 * The number of packed values. Throws an error when the bytes end within a
 * value.
 */
const countPackedValues = (
  field: DescField,
  valueWireType: WireType,
  bytes: Uint8Array,
  path: string,
) => {
  if (field.scalar === ScalarType.FLOAT)
    return readPackedFloats(bytes, path).length;

  const reader = new BinaryReader(bytes);
  let count = 0;
  for (; reader.pos < reader.len; count += 1) reader.skip(valueWireType);
  return count;
};

/**
 * Checks the fields of the bytes against the message.
 *
 * @param path The field numbers of the message, for example `6.1`. The
 *   errors contain it.
 * @param entryCounts The entries of each repeated field in the frame by its
 *   path. They add up over all occurrences of the path, like the entries of
 *   a message that occurs more than once and merges.
 */
const checkMessage = (
  descriptor: DescMessage,
  bytes: Uint8Array,
  path: string,
  entryCounts: Map<string, number>,
) => {
  const reader = new BinaryReader(bytes);

  while (reader.pos < reader.len) {
    const [fieldNumber, wireType] = reader.tag();
    const field = findProtobufField(descriptor, fieldNumber);
    if (field === undefined) {
      reader.skip(wireType, fieldNumber);
      continue;
    }

    const fieldPath = path === "" ? `${fieldNumber}` : `${path}.${fieldNumber}`;
    const wireTypes = getWireTypes(field);
    if (!wireTypes.includes(wireType))
      throw new Error(
        `The field ${fieldPath} has the wire type ${wireType}, not ${wireTypes.join(" or ")}`,
      );

    const [, valueWireType] = wireTypes;
    let entries = 1;
    if (wireType === WireType.LengthDelimited && valueWireType !== undefined)
      entries = countPackedValues(
        field,
        valueWireType,
        reader.bytes(),
        fieldPath,
      );
    else if (field.message !== undefined && field.fieldKind !== "map")
      checkMessage(field.message, reader.bytes(), fieldPath, entryCounts);
    else reader.skip(wireType, fieldNumber);

    if (field.fieldKind !== "list") continue;
    const entryCount = (entryCounts.get(fieldPath) ?? 0) + entries;
    if (entryCount > MAXIMUM_REPEATED_ENTRIES)
      throw new Error(
        `The repeated field ${fieldPath} has more than ${MAXIMUM_REPEATED_ENTRIES} entries`,
      );
    entryCounts.set(fieldPath, entryCount);
  }
};

/**
 * Decodes one message. Throws an error when the bytes do not match the
 * schema (see above). The message of the error contains no value of the
 * bytes.
 */
export const decodeProtobufMessage = <Schema extends DescMessage>(
  schema: Schema,
  bytes: Uint8Array,
): MessageShape<Schema> => {
  checkMessage(schema, bytes, "", new Map());
  return fromBinary(schema, bytes, { readUnknownFields: false });
};
