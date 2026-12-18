import { BinaryReader, WireType } from "@bufbuild/protobuf/wire";

/**
 * A reader of the binary wire format of protobuf for messages that a
 * definition in TypeScript describes. The gRPC interface of the game has no
 * reflection and no published `.proto` files, thus the definitions come from
 * our recordings (see `grpcFrameMappings.ts`).
 *
 * The reader follows the rules of proto3:
 *
 * - It skips a field that the definition does not have.
 * - A field of the definition with a different wire type is an error.
 * - A text that is not valid UTF-8 is an error.
 * - An absent field has its default value: 0, false, an empty text, null for
 *   a message and an empty list for a repeated message or packed floats.
 * - When a field occurs more than once, the last value applies. A message
 *   merges with the earlier value, a repeated message adds an item, and
 *   packed floats add their values.
 */

export enum ProtobufFieldType {
  Float = "float",
  /** A 64-bit float (wire type 1) */
  Double = "double",
  Int32 = "int32",
  /** A `bigint`, because the values can be above `Number.MAX_SAFE_INTEGER` */
  Int64 = "int64",
  Bool = "bool",
  String = "string",
  Message = "message",
  RepeatedMessage = "repeated_message",
  /**
   * A repeated float in the packed encoding: one length-delimited field with
   * 4 bytes (a little-endian 32-bit float) for each value
   */
  PackedFloats = "packed_floats",
}

type MessageFieldType =
  ProtobufFieldType.Message | ProtobufFieldType.RepeatedMessage;

type ScalarFieldType = Exclude<ProtobufFieldType, MessageFieldType>;

interface ScalarFieldDefinition<Type extends ScalarFieldType> {
  readonly fieldNumber: number;
  readonly type: Type;
}

interface MessageFieldDefinition<
  Type extends MessageFieldType,
  Definition extends ProtobufMessageDefinition,
> {
  readonly fieldNumber: number;
  readonly type: Type;
  readonly message: Definition;
}

type ProtobufFieldDefinition =
  | ScalarFieldDefinition<ScalarFieldType>
  | MessageFieldDefinition<MessageFieldType, ProtobufMessageDefinition>;

/** The fields of a message by our names */
export interface ProtobufMessageDefinition {
  readonly [name: string]: ProtobufFieldDefinition;
}

export const floatField = (fieldNumber: number) => ({
  fieldNumber,
  type: ProtobufFieldType.Float as const,
});

export const doubleField = (fieldNumber: number) => ({
  fieldNumber,
  type: ProtobufFieldType.Double as const,
});

export const packedFloatsField = (fieldNumber: number) => ({
  fieldNumber,
  type: ProtobufFieldType.PackedFloats as const,
});

export const int32Field = (fieldNumber: number) => ({
  fieldNumber,
  type: ProtobufFieldType.Int32 as const,
});

export const int64Field = (fieldNumber: number) => ({
  fieldNumber,
  type: ProtobufFieldType.Int64 as const,
});

export const boolField = (fieldNumber: number) => ({
  fieldNumber,
  type: ProtobufFieldType.Bool as const,
});

export const stringField = (fieldNumber: number) => ({
  fieldNumber,
  type: ProtobufFieldType.String as const,
});

export const messageField = <Definition extends ProtobufMessageDefinition>(
  fieldNumber: number,
  message: Definition,
) => ({ fieldNumber, type: ProtobufFieldType.Message as const, message });

export const repeatedMessageField = <
  Definition extends ProtobufMessageDefinition,
>(
  fieldNumber: number,
  message: Definition,
) => ({
  fieldNumber,
  type: ProtobufFieldType.RepeatedMessage as const,
  message,
});

type DecodedField<Field extends ProtobufFieldDefinition> =
  Field extends MessageFieldDefinition<
    ProtobufFieldType.Message,
    infer Definition extends ProtobufMessageDefinition
  >
    ? DecodedProtobufMessage<Definition> | null
    : Field extends MessageFieldDefinition<
          ProtobufFieldType.RepeatedMessage,
          infer Definition extends ProtobufMessageDefinition
        >
      ? DecodedProtobufMessage<Definition>[]
      : Field extends ScalarFieldDefinition<ProtobufFieldType.Int64>
        ? bigint
        : Field extends ScalarFieldDefinition<ProtobufFieldType.Bool>
          ? boolean
          : Field extends ScalarFieldDefinition<ProtobufFieldType.String>
            ? string
            : Field extends ScalarFieldDefinition<ProtobufFieldType.PackedFloats>
              ? number[]
              : number;

export type DecodedProtobufMessage<
  Definition extends ProtobufMessageDefinition,
> = {
  [Name in keyof Definition]: DecodedField<Definition[Name]>;
};

const WIRE_TYPES = {
  [ProtobufFieldType.Float]: WireType.Bit32,
  [ProtobufFieldType.Double]: WireType.Bit64,
  [ProtobufFieldType.Int32]: WireType.Varint,
  [ProtobufFieldType.Int64]: WireType.Varint,
  [ProtobufFieldType.Bool]: WireType.Varint,
  [ProtobufFieldType.String]: WireType.LengthDelimited,
  [ProtobufFieldType.Message]: WireType.LengthDelimited,
  [ProtobufFieldType.RepeatedMessage]: WireType.LengthDelimited,
  [ProtobufFieldType.PackedFloats]: WireType.LengthDelimited,
} as const satisfies Record<ProtobufFieldType, WireType>;

const getDefaultValue = (field: ProtobufFieldDefinition) => {
  switch (field.type) {
    case ProtobufFieldType.Float:
    case ProtobufFieldType.Double:
    case ProtobufFieldType.Int32:
      return 0;
    case ProtobufFieldType.Int64:
      return 0n;
    case ProtobufFieldType.Bool:
      return false;
    case ProtobufFieldType.String:
      return "";
    case ProtobufFieldType.Message:
      return null;
    case ProtobufFieldType.RepeatedMessage:
    case ProtobufFieldType.PackedFloats:
      return [];
    default:
      throw new Error(
        `Unknown protobuf field type: ${JSON.stringify(field satisfies never)}`,
      );
  }
};

/** A message with the default value of each field, like an empty message */
export const createDefaultProtobufMessage = <
  Definition extends ProtobufMessageDefinition,
>(
  definition: Definition,
) =>
  Object.fromEntries(
    Object.entries(definition).map(([name, field]) => [
      name,
      getDefaultValue(field),
    ]),
  ) as DecodedProtobufMessage<Definition>;

const findField = (
  definition: ProtobufMessageDefinition,
  fieldNumber: number,
) =>
  Object.entries(definition).find(
    ([, field]) => field.fieldNumber === fieldNumber,
  );

/** The bytes of one value of packed floats */
const FLOAT_BYTES = 4;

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

/**
 * Merges the fields of the bytes into the message. The path is the path of
 * the field numbers of the message for the errors, for example `6.1`.
 */
const mergeMessage = (
  definition: ProtobufMessageDefinition,
  bytes: Uint8Array,
  message: Record<string, unknown>,
  path: string,
) => {
  const reader = new BinaryReader(bytes);

  while (reader.pos < reader.len) {
    const [fieldNumber, wireType] = reader.tag();
    const entry = findField(definition, fieldNumber);
    if (entry === undefined) {
      reader.skip(wireType, fieldNumber);
      continue;
    }

    const [name, field] = entry;
    const fieldPath = path === "" ? `${fieldNumber}` : `${path}.${fieldNumber}`;
    if (wireType !== WIRE_TYPES[field.type])
      throw new Error(
        `The field ${fieldPath} has the wire type ${wireType}, not ${WIRE_TYPES[field.type]}`,
      );

    switch (field.type) {
      case ProtobufFieldType.Float:
        message[name] = reader.float();
        break;

      case ProtobufFieldType.Double:
        message[name] = reader.double();
        break;

      case ProtobufFieldType.Int32:
        message[name] = reader.int32();
        break;

      case ProtobufFieldType.Int64:
        message[name] = BigInt(reader.int64());
        break;

      case ProtobufFieldType.Bool:
        message[name] = reader.bool();
        break;

      case ProtobufFieldType.String:
        message[name] = reader.string(true);
        break;

      case ProtobufFieldType.Message:
        message[name] = mergeMessage(
          field.message,
          reader.bytes(),
          (message[name] as Record<string, unknown> | null) ??
            createDefaultProtobufMessage(field.message),
          fieldPath,
        );
        break;

      case ProtobufFieldType.RepeatedMessage:
        (message[name] as unknown[]).push(
          mergeMessage(
            field.message,
            reader.bytes(),
            createDefaultProtobufMessage(field.message),
            fieldPath,
          ),
        );
        break;

      case ProtobufFieldType.PackedFloats:
        (message[name] as number[]).push(
          ...readPackedFloats(reader.bytes(), fieldPath),
        );
        break;

      default:
        throw new Error(
          `Unknown protobuf field type: ${JSON.stringify(field satisfies never)}`,
        );
    }
  }

  return message;
};

/**
 * Decodes one message. Throws an error when the bytes do not match the
 * definition. The message of the error contains no value of the bytes.
 */
export const decodeProtobufMessage = <
  Definition extends ProtobufMessageDefinition,
>(
  definition: Definition,
  bytes: Uint8Array,
) =>
  mergeMessage(
    definition,
    bytes,
    createDefaultProtobufMessage(definition),
    "",
  ) as DecodedProtobufMessage<Definition>;
