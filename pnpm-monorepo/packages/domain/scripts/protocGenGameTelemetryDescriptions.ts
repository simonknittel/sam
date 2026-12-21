import type { DescEnum, DescField, DescMessage } from "@bufbuild/protobuf";
import {
  createEcmaScriptPlugin,
  getComments,
  runNodeJs,
} from "@bufbuild/protoplugin";

/**
 * A plugin of `buf generate` (see `buf.gen.yaml`): it writes the comments of
 * the fields of `TelemetryStreamResponse` into `descriptions.ts`. The Game
 * Telemetry Inspector shows them.
 */

const FRAME_MESSAGE = "sc.game.telemetry.v1.TelemetryStreamResponse";

/** The lines of the comment above the element. Empty without a comment. */
const getComment = (desc: DescMessage | DescEnum | DescField) =>
  (getComments(desc).leading ?? "")
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => line.trim())
    .join("\n");

const listMessages = (messages: readonly DescMessage[]): DescMessage[] =>
  messages.flatMap((message) => [
    message,
    ...listMessages(message.nestedMessages),
  ]);

/** The message types that more than one field uses, for example `Gauge` */
const findSharedMessages = (messages: readonly DescMessage[]) => {
  const fieldMessages = messages
    .flatMap(({ fields }) => fields)
    .flatMap((field) => (field.message ? [field.message] : []));

  return new Set(
    fieldMessages.filter(
      (message, index) => fieldMessages.indexOf(message) !== index,
    ),
  );
};

/**
 * The descriptions of all fields by their official names, for example
 * `actor.vitals.heart_rate`: the comment of the field. Without one, the
 * comment of its type, else of its message. The fields of a shared message
 * only have general comments, thus the description of the field that uses
 * the message comes first.
 */
const listFieldDescriptions = (
  message: DescMessage,
  sharedMessages: ReadonlySet<DescMessage>,
  parentName = "",
  parentParagraphs: readonly string[] = [],
): [name: string, description: string][] =>
  message.fields.flatMap((field) => {
    const name = parentName === "" ? field.name : `${parentName}.${field.name}`;
    const type = field.message ?? field.enum;
    const comment =
      getComment(field) ||
      (type ? getComment(type) : "") ||
      getComment(message);
    const paragraphs = Array.from(
      new Set([
        ...(sharedMessages.has(message) ? parentParagraphs : []),
        comment,
      ]),
    );

    return [
      [name, paragraphs.join("\n\n")],
      ...(field.message
        ? listFieldDescriptions(field.message, sharedMessages, name, paragraphs)
        : []),
    ];
  });

const plugin = createEcmaScriptPlugin({
  name: "protoc-gen-game-telemetry-descriptions",
  version: "1",
  generateTs: (schema) => {
    const messages = listMessages(
      schema.files.flatMap(({ messages }) => messages),
    );
    const frameMessage = messages.find(
      ({ typeName }) => typeName === FRAME_MESSAGE,
    );
    if (!frameMessage) throw new Error(`No message ${FRAME_MESSAGE}`);

    const descriptions = listFieldDescriptions(
      frameMessage,
      findSharedMessages(messages),
    );
    const withoutDescription = descriptions.filter(
      ([, description]) => description === "",
    );
    if (withoutDescription.length > 0)
      throw new Error(
        `No description of ${withoutDescription.map(([name]) => name).join(", ")}`,
      );

    schema.generateFile("descriptions.ts").print(`/*
 * The descriptions of the fields of the Game Telemetry: the comments of the
 * official \`.proto\` files in
 * \`pnpm-monorepo/packages/domain/game-telemetry-proto/\`. Generated, see
 * \`README.md\` of this folder.
 */

/** By the official name, for example \`actor.vitals.heart_rate\` */
export const GAME_TELEMETRY_DESCRIPTIONS: Readonly<Record<string, string>> = ${JSON.stringify(Object.fromEntries(descriptions), null, 2)};`);
  },
});

runNodeJs(plugin);
