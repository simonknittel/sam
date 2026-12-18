import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { TELEMETRY_STREAM_RESPONSE } from "./gameTelemetryDefinitions.js";
import { findGrpcFrameMapping } from "./grpcFrameMappings.js";
import {
  ProtobufFieldType,
  type ProtobufEnumValues,
  type ProtobufFieldDefinition,
  type ProtobufMessageDefinition,
} from "./protobufWireFormat.js";

/**
 * Checks the definitions of SAM against the official `.proto` files of the
 * Game Telemetry (decision 68). A small parser reads the subset of the proto3
 * syntax that the files use: messages, enums, nested types, the labels
 * `optional` and `repeated`, `reserved` and `service`. It throws on other
 * syntax, thus a new kind of syntax in a new copy of the files fails the
 * test.
 */

const PROTO_FOLDER = join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "..",
  "remote-control-program-definitions",
  "game-telemetry-proto",
  "proto",
  "sc",
  "game",
  "telemetry",
  "v1",
);

const PACKAGE = "sc.game.telemetry.v1";

enum FieldLabel {
  None = "none",
  Optional = "optional",
  Repeated = "repeated",
}

interface ProtoField {
  readonly name: string;
  readonly number: number;
  readonly label: FieldLabel;
  /** As written, for example `float`, `Gauge` or `sc.game.telemetry.v1.FrameHeader` */
  readonly typeName: string;
  /** The full name of the message of the field, for the scope rules */
  readonly scope: string;
}

interface ProtoMessage {
  readonly fields: ProtoField[];
}

interface ProtoEnum {
  readonly values: { readonly name: string; readonly number: number }[];
}

/** The types of all files by their full names, for example `sc.game.telemetry.v1.Gauge` */
interface ProtoSchema {
  readonly messages: Map<string, ProtoMessage>;
  readonly enums: Map<string, ProtoEnum>;
}

const TOKEN = /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"[^"]*"|[\w.]+|[{}[\]()<>;=,]/gy;

const tokenize = (source: string) => {
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length) {
    const start = TOKEN.lastIndex;
    const match = TOKEN.exec(source);
    if (!match) throw new Error(`Unknown syntax at the character ${start}`);
    const [token] = match;
    if (/^\s/.test(token) || token.startsWith("//") || token.startsWith("/*"))
      continue;
    tokens.push(token);
  }
  return tokens;
};

class ProtoParser {
  readonly #tokens: readonly string[];
  readonly #schema: ProtoSchema;
  #position = 0;

  constructor(tokens: readonly string[], schema: ProtoSchema) {
    this.#tokens = tokens;
    this.#schema = schema;
  }

  #next() {
    const token = this.#tokens[this.#position];
    if (token === undefined) throw new Error("Unexpected end of the file");
    this.#position += 1;
    return token;
  }

  #peek() {
    return this.#tokens[this.#position];
  }

  #expect(expected: string) {
    const token = this.#next();
    if (token !== expected)
      throw new Error(`Expected ${expected}, not ${token}`);
  }

  /** Skips to the end of the statement */
  #skipStatement() {
    while (this.#next() !== ";");
  }

  /** Skips options of a field or an enum value, for example `[deprecated = true]` */
  #skipOptions() {
    if (this.#peek() === "[") while (this.#next() !== "]");
  }

  /** Skips a block, for example a service */
  #skipBlock() {
    while (this.#next() !== "{");
    let depth = 1;
    while (depth > 0) {
      const token = this.#next();
      if (token === "{") depth += 1;
      if (token === "}") depth -= 1;
    }
  }

  parseFile() {
    let packageName = "";
    while (this.#peek() !== undefined) {
      const token = this.#next();
      switch (token) {
        case "syntax":
          this.#expect("=");
          this.#expect('"proto3"');
          this.#expect(";");
          break;
        case "package":
          packageName = this.#next();
          this.#expect(";");
          break;
        case "import":
        case "option":
          this.#skipStatement();
          break;
        case "message":
          this.#parseMessage(packageName);
          break;
        case "enum":
          this.#parseEnum(packageName);
          break;
        case "service":
          this.#skipBlock();
          break;
        default:
          throw new Error(`Unknown statement: ${token}`);
      }
    }
  }

  #parseMessage(scope: string) {
    const fullName = `${scope}.${this.#next()}`;
    const message: ProtoMessage = { fields: [] };
    this.#schema.messages.set(fullName, message);
    this.#expect("{");

    for (;;) {
      const token = this.#next();
      switch (token) {
        case "}":
          return;
        case "message":
          this.#parseMessage(fullName);
          continue;
        case "enum":
          this.#parseEnum(fullName);
          continue;
        case "reserved":
        case "option":
          this.#skipStatement();
          continue;
        case "oneof":
        case "map":
        case "extensions":
        case "extend":
        case "group":
          throw new Error(`The syntax ${token} is not supported`);
        default:
          break;
      }

      const label =
        token === "optional"
          ? FieldLabel.Optional
          : token === "repeated"
            ? FieldLabel.Repeated
            : FieldLabel.None;
      const typeName = label === FieldLabel.None ? token : this.#next();
      const name = this.#next();
      this.#expect("=");
      const number = Number(this.#next());
      this.#skipOptions();
      this.#expect(";");
      message.fields.push({ name, number, label, typeName, scope: fullName });
    }
  }

  #parseEnum(scope: string) {
    const fullName = `${scope}.${this.#next()}`;
    const protoEnum: ProtoEnum = { values: [] };
    this.#schema.enums.set(fullName, protoEnum);
    this.#expect("{");

    for (;;) {
      const token = this.#next();
      if (token === "}") return;
      if (token === "reserved" || token === "option") {
        this.#skipStatement();
        continue;
      }

      this.#expect("=");
      const number = Number(this.#next());
      this.#skipOptions();
      this.#expect(";");
      protoEnum.values.push({ name: token, number });
    }
  }
}

const readSchema = async () => {
  const schema: ProtoSchema = { messages: new Map(), enums: new Map() };
  for (const fileName of ["types.proto", "api.proto"])
    new ProtoParser(
      tokenize(await readFile(join(PROTO_FOLDER, fileName), "utf8")),
      schema,
    ).parseFile();
  return schema;
};

const SCALAR_TYPES: Readonly<Record<string, ProtobufFieldType>> = {
  float: ProtobufFieldType.Float,
  double: ProtobufFieldType.Double,
  int32: ProtobufFieldType.Int32,
  int64: ProtobufFieldType.Int64,
  uint32: ProtobufFieldType.Uint32,
  uint64: ProtobufFieldType.Uint64,
  bool: ProtobufFieldType.Bool,
  string: ProtobufFieldType.String,
};

/** The full name of the type of a field with the scope rules of protobuf: the innermost scope first */
const resolveType = (schema: ProtoSchema, { typeName, scope }: ProtoField) => {
  if (typeName.startsWith(".")) return typeName.slice(1);

  const scopeParts = scope.split(".");
  for (let length = scopeParts.length; length >= 0; length -= 1) {
    const candidate = [...scopeParts.slice(0, length), typeName].join(".");
    if (schema.messages.has(candidate) || schema.enums.has(candidate))
      return candidate;
  }
  throw new Error(`Unknown type ${typeName} in ${scope}`);
};

const toScreamingSnakeCase = (name: string) =>
  name.replaceAll(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase();

const toPascalCase = (screamingSnakeCase: string) =>
  screamingSnakeCase
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join("");

/**
 * The TypeScript enum has the values of the `.proto` enum, with the names
 * without the prefix of the enum in PascalCase
 */
const compareEnum = (
  schema: ProtoSchema,
  enumFullName: string,
  enumValues: ProtobufEnumValues | undefined,
  path: string,
  problems: string[],
) => {
  const protoEnum = schema.enums.get(enumFullName);
  const prefix = `${toScreamingSnakeCase(enumFullName.split(".").at(-1) ?? "")}_`;
  const expected = (protoEnum?.values ?? []).map(({ name, number }) => [
    name.startsWith(prefix) ? toPascalCase(name.slice(prefix.length)) : name,
    number,
  ]);
  const actual = Object.entries(enumValues ?? {}).filter(
    ([, value]) => typeof value === "number",
  );

  if (JSON.stringify(actual) !== JSON.stringify(expected))
    problems.push(
      `${path}: the enum values ${JSON.stringify(actual)} are not ${JSON.stringify(expected)} of ${enumFullName}`,
    );
};

const getExpectedType = (schema: ProtoSchema, field: ProtoField) => {
  const scalarType = SCALAR_TYPES[field.typeName];
  if (
    scalarType === ProtobufFieldType.Float &&
    field.label === FieldLabel.Repeated
  )
    return { type: ProtobufFieldType.RepeatedFloat, typeFullName: "" };
  if (scalarType) return { type: scalarType, typeFullName: "" };

  const typeFullName = resolveType(schema, field);
  if (schema.enums.has(typeFullName))
    return { type: ProtobufFieldType.Enum, typeFullName };
  return {
    type:
      field.label === FieldLabel.Repeated
        ? ProtobufFieldType.RepeatedMessage
        : ProtobufFieldType.Message,
    typeFullName,
  };
};

/**
 * The differences between a definition of SAM and a message of the `.proto`
 * files, also of the nested messages. A different field, type, label or enum
 * value is a problem, and so is a field that only one of them has.
 */
const compareMessage = (
  schema: ProtoSchema,
  definition: ProtobufMessageDefinition,
  messageFullName: string,
  path: string,
  problems: string[],
) => {
  const message = schema.messages.get(messageFullName);
  if (!message) {
    problems.push(`${path}: no message ${messageFullName}`);
    return;
  }

  for (const name of Object.keys(definition))
    if (!message.fields.some((field) => field.name === name))
      problems.push(`${path}.${name}: not in ${messageFullName}`);

  for (const protoField of message.fields) {
    const fieldPath =
      path === "" ? protoField.name : `${path}.${protoField.name}`;
    const field: ProtobufFieldDefinition | undefined =
      definition[protoField.name];
    if (!field) {
      problems.push(`${fieldPath}: missing`);
      continue;
    }

    const expected = getExpectedType(schema, protoField);
    if (field.fieldNumber !== protoField.number)
      problems.push(
        `${fieldPath}: the field number ${field.fieldNumber} is not ${protoField.number}`,
      );
    if (field.type !== expected.type) {
      problems.push(
        `${fieldPath}: the type ${field.type} is not ${expected.type}`,
      );
      continue;
    }

    switch (field.type) {
      case ProtobufFieldType.Message:
      case ProtobufFieldType.RepeatedMessage:
        compareMessage(
          schema,
          field.message,
          expected.typeFullName,
          fieldPath,
          problems,
        );
        break;

      case ProtobufFieldType.RepeatedFloat:
        break;

      default: {
        const isOptional = protoField.label === FieldLabel.Optional;
        if (field.isOptional !== isOptional)
          problems.push(
            `${fieldPath}: optional is ${field.isOptional}, not ${isOptional}`,
          );
        if (field.type === ProtobufFieldType.Enum)
          compareEnum(
            schema,
            expected.typeFullName,
            field.enumValues,
            fieldPath,
            problems,
          );
        break;
      }
    }
  }
};

test("the definitions of the frames are the official schema", async () => {
  const schema = await readSchema();
  const problems: string[] = [];

  compareMessage(
    schema,
    TELEMETRY_STREAM_RESPONSE,
    `${PACKAGE}.TelemetryStreamResponse`,
    "",
    problems,
  );

  expect(problems).toEqual([]);
});

/** The official names of all fields, for example `actor.vitals.health.current` */
const listFieldNames = (
  definition: ProtobufMessageDefinition,
  parentName = "",
): string[] =>
  Object.entries(definition).flatMap(([name, field]) => {
    const fieldName = parentName === "" ? name : `${parentName}.${name}`;
    return field.type === ProtobufFieldType.Message ||
      field.type === ProtobufFieldType.RepeatedMessage
      ? [fieldName, ...listFieldNames(field.message, fieldName)]
      : [fieldName];
  });

test("the mapping of 5.0 reads the official definitions, and its labels name official fields", () => {
  const mapping = findGrpcFrameMapping("5.0.0");
  if (!mapping) throw new Error("No mapping of the game version");

  expect(mapping.frameDefinition).toBe(TELEMETRY_STREAM_RESPONSE);
  const fieldNames = new Set(listFieldNames(mapping.frameDefinition));
  expect(
    Object.keys(mapping.fieldLabels).filter((name) => !fieldNames.has(name)),
  ).toEqual([]);
});
