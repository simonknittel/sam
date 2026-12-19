import { BinaryReader, WireType } from "@bufbuild/protobuf/wire";

/**
 * A reader of the binary wire format of protobuf for messages that a
 * definition in TypeScript describes (see `gameTelemetryDefinitions.ts`). The
 * gRPC interface of the game has no reflection, thus SAM keeps its own
 * definitions, and a test checks them against the official `.proto` files.
 *
 * The reader follows the rules of proto3:
 *
 * - It skips a field that the definition does not have.
 * - A field of the definition with a different wire type is an error.
 * - A text that is not valid UTF-8 is an error.
 * - An absent field has its default value: 0, false, an empty text, null for
 *   a message and an empty list for a repeated field. An absent field with
 *   `optional` (explicit presence) is null.
 * - When a field occurs more than once, the last value applies. A message
 *   merges with the earlier value, and a repeated field adds its values.
 */

export enum ProtobufFieldType {
  Float = "float",
  Double = "double",
  Int32 = "int32",
  /** A `bigint`, because the values can be above `Number.MAX_SAFE_INTEGER` */
  Int64 = "int64",
  Uint32 = "uint32",
  /** A `bigint`, like `Int64` */
  Uint64 = "uint64",
  Bool = "bool",
  String = "string",
  /** A number. The definition names the TypeScript enum of the values. */
  Enum = "enum",
  Message = "message",
  RepeatedMessage = "repeated_message",
  /**
   * A repeated float: packed (one length-delimited field with 4 bytes, a
   * little-endian 32-bit float, for each value) or one field for each value
   */
  RepeatedFloat = "repeated_float",
}

type MessageFieldType =
  ProtobufFieldType.Message | ProtobufFieldType.RepeatedMessage;

type ScalarFieldType = Exclude<
  ProtobufFieldType,
  MessageFieldType | ProtobufFieldType.RepeatedFloat
>;

/** A TypeScript enum with numbers, for example `GameCrewRole` */
export type ProtobufEnumValues = Readonly<Record<string, string | number>>;

interface ScalarFieldDefinition<Type extends ScalarFieldType> {
  readonly fieldNumber: number;
  readonly type: Type;
  /** `optional` of proto3: the value is null when the field is absent */
  readonly isOptional: boolean;
  /** Only for an enum: its values */
  readonly enumValues?: ProtobufEnumValues;
}

interface RepeatedFloatFieldDefinition {
  readonly fieldNumber: number;
  readonly type: ProtobufFieldType.RepeatedFloat;
}

interface MessageFieldDefinition<
  Type extends MessageFieldType,
  Definition extends ProtobufMessageDefinition,
> {
  readonly fieldNumber: number;
  readonly type: Type;
  readonly message: Definition;
}

export type ProtobufFieldDefinition =
  | ScalarFieldDefinition<ScalarFieldType>
  | RepeatedFloatFieldDefinition
  | MessageFieldDefinition<MessageFieldType, ProtobufMessageDefinition>;

/** The fields of a message by their names in the `.proto` file */
export interface ProtobufMessageDefinition {
  readonly [name: string]: ProtobufFieldDefinition;
}

const scalarField =
  <Type extends ScalarFieldType>(type: Type) =>
  (fieldNumber: number) => ({ fieldNumber, type, isOptional: false as const });

export const floatField = scalarField(ProtobufFieldType.Float);
export const doubleField = scalarField(ProtobufFieldType.Double);
export const int32Field = scalarField(ProtobufFieldType.Int32);
export const int64Field = scalarField(ProtobufFieldType.Int64);
export const uint32Field = scalarField(ProtobufFieldType.Uint32);
export const uint64Field = scalarField(ProtobufFieldType.Uint64);
export const boolField = scalarField(ProtobufFieldType.Bool);
export const stringField = scalarField(ProtobufFieldType.String);

export const enumField = (
  fieldNumber: number,
  enumValues: ProtobufEnumValues,
) => ({
  fieldNumber,
  type: ProtobufFieldType.Enum as const,
  isOptional: false as const,
  enumValues,
});

/** `optional` of proto3 for a scalar field */
export const optional = <
  Field extends ScalarFieldDefinition<ScalarFieldType> & {
    readonly isOptional: false;
  },
>(
  field: Field,
) => ({ ...field, isOptional: true as const });

export const repeatedFloatField = (fieldNumber: number) => ({
  fieldNumber,
  type: ProtobufFieldType.RepeatedFloat as const,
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

type ScalarValue<Type extends ScalarFieldType> = Type extends
  ProtobufFieldType.Int64 | ProtobufFieldType.Uint64
  ? bigint
  : Type extends ProtobufFieldType.Bool
    ? boolean
    : Type extends ProtobufFieldType.String
      ? string
      : number;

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
      : Field extends RepeatedFloatFieldDefinition
        ? number[]
        : Field extends ScalarFieldDefinition<infer Type>
          ? Field["isOptional"] extends true
            ? ScalarValue<Type> | null
            : ScalarValue<Type>
          : never;

export type DecodedProtobufMessage<
  Definition extends ProtobufMessageDefinition,
> = {
  [Name in keyof Definition]: DecodedField<Definition[Name]>;
};

/** The wire types of a field type. Only a repeated float has two. */
const WIRE_TYPES = {
  [ProtobufFieldType.Float]: [WireType.Bit32],
  [ProtobufFieldType.Double]: [WireType.Bit64],
  [ProtobufFieldType.Int32]: [WireType.Varint],
  [ProtobufFieldType.Int64]: [WireType.Varint],
  [ProtobufFieldType.Uint32]: [WireType.Varint],
  [ProtobufFieldType.Uint64]: [WireType.Varint],
  [ProtobufFieldType.Bool]: [WireType.Varint],
  [ProtobufFieldType.String]: [WireType.LengthDelimited],
  [ProtobufFieldType.Enum]: [WireType.Varint],
  [ProtobufFieldType.Message]: [WireType.LengthDelimited],
  [ProtobufFieldType.RepeatedMessage]: [WireType.LengthDelimited],
  [ProtobufFieldType.RepeatedFloat]: [WireType.LengthDelimited, WireType.Bit32],
} as const satisfies Record<ProtobufFieldType, readonly WireType[]>;

const getDefaultValue = (field: ProtobufFieldDefinition) => {
  switch (field.type) {
    case ProtobufFieldType.Message:
      return null;
    case ProtobufFieldType.RepeatedMessage:
    case ProtobufFieldType.RepeatedFloat:
      return [];
    default:
      break;
  }

  if (field.isOptional) return null;
  switch (field.type) {
    case ProtobufFieldType.Float:
    case ProtobufFieldType.Double:
    case ProtobufFieldType.Int32:
    case ProtobufFieldType.Uint32:
    case ProtobufFieldType.Enum:
      return 0;
    case ProtobufFieldType.Int64:
    case ProtobufFieldType.Uint64:
      return 0n;
    case ProtobufFieldType.Bool:
      return false;
    case ProtobufFieldType.String:
      return "";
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

/** The name and the definition of a field number. Undefined: an unknown field. */
export const findProtobufField = (
  definition: ProtobufMessageDefinition,
  fieldNumber: number,
) =>
  Object.entries(definition).find(
    ([, field]) => field.fieldNumber === fieldNumber,
  );

/**
 * The entries of one repeated field of a message. The game has a maximum of 64
 * (the weapons). An empty entry has only 2 bytes, thus a small frame can
 * contain thousands of them.
 */
const MAXIMUM_REPEATED_ENTRIES = 256;

const addRepeatedEntries = <Entry>(
  entries: unknown,
  newEntries: readonly Entry[],
  path: string,
) => {
  const list = entries as Entry[];
  if (list.length + newEntries.length > MAXIMUM_REPEATED_ENTRIES)
    throw new Error(
      `The repeated field ${path} has more than ${MAXIMUM_REPEATED_ENTRIES} entries`,
    );

  list.push(...newEntries);
};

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

const readScalar = (
  reader: BinaryReader,
  type: ScalarFieldType,
): number | bigint | boolean | string => {
  switch (type) {
    case ProtobufFieldType.Float:
      return reader.float();
    case ProtobufFieldType.Double:
      return reader.double();
    case ProtobufFieldType.Int32:
    case ProtobufFieldType.Enum:
      return reader.int32();
    case ProtobufFieldType.Uint32:
      return reader.uint32();
    case ProtobufFieldType.Int64:
      return BigInt(reader.int64());
    case ProtobufFieldType.Uint64:
      return BigInt(reader.uint64());
    case ProtobufFieldType.Bool:
      return reader.bool();
    case ProtobufFieldType.String:
      return reader.string(true);
    default:
      throw new Error(`Unknown protobuf field type: ${type satisfies never}`);
  }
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
    const entry = findProtobufField(definition, fieldNumber);
    if (entry === undefined) {
      reader.skip(wireType, fieldNumber);
      continue;
    }

    const [name, field] = entry;
    const fieldPath = path === "" ? `${fieldNumber}` : `${path}.${fieldNumber}`;
    const wireTypes: readonly WireType[] = WIRE_TYPES[field.type];
    if (!wireTypes.includes(wireType))
      throw new Error(
        `The field ${fieldPath} has the wire type ${wireType}, not ${wireTypes.join(" or ")}`,
      );

    switch (field.type) {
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
        addRepeatedEntries(
          message[name],
          [
            mergeMessage(
              field.message,
              reader.bytes(),
              createDefaultProtobufMessage(field.message),
              fieldPath,
            ),
          ],
          fieldPath,
        );
        break;

      case ProtobufFieldType.RepeatedFloat:
        addRepeatedEntries(
          message[name],
          wireType === WireType.Bit32
            ? [reader.float()]
            : readPackedFloats(reader.bytes(), fieldPath),
          fieldPath,
        );
        break;

      default:
        message[name] = readScalar(reader, field.type);
        break;
    }
  }

  return message;
};

/**
 * Decodes one message. Throws an error when the bytes do not match the
 * definition, or have too many entries of a repeated field. The message of the error contains no value of the bytes.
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
