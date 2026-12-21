import * as z from "zod";
import { GRPC_CONNECTOR } from "./catalog.js";
import {
  grpcFrameBlockDescriptionSchema,
  grpcFrameContextSchema,
  messageIdSchema,
  protocolVersionSchema,
  timeSchema,
} from "./protocol.js";

/**
 * The binary messages of the protocol from a runtime to the relay service
 * (see `protocol.ts`). The frames of the game go up in binary
 * messages, because Base64 makes them one third larger.
 *
 * A message is:
 *
 * - 4 bytes: the number of the bytes of the header (unsigned, little-endian)
 * - the header: one JSON object in UTF-8 (`binaryUpMessageHeaderSchema`)
 * - the compressed frames up to the end of the message (see
 *   `grpcFrameBlock.ts`)
 */

/** The bytes of the number before the header */
const HEADER_LENGTH_BYTES = 4;

/**
 * The limit of the header. The longest valid header has less than 1,000
 * bytes. The limit bounds the work for one message.
 */
export const MAXIMUM_BINARY_HEADER_BYTES = 4_096;

export enum BinaryUpMessageType {
  /** The history lane: the relay stores the block and answers with an `ack` */
  GrpcFrameBlock = "grpc_frame_block",
  /**
   * The live lane: the relay gives the values to the viewers. It does not
   * store the frames and does not answer. The runtime does not send a
   * message again.
   */
  GrpcLiveFrames = "grpc_live_frames",
}

/**
 * The changed frames since the last message of the live lane: each frame
 * that is different from the frame before it, because the game sends some
 * values only in one frame (for example a death). Without a changed frame,
 * the runtime sends no message: the blocks of the history lane tell the relay
 * that the game still runs.
 */
export const grpcLiveFramesDescriptionSchema = grpcFrameContextSchema.extend({
  frame_count: z.int32().min(1).max(GRPC_CONNECTOR.maximumFramesPerLiveMessage),
  /** The time of the arrival of the first frame at the connector */
  started_at: timeSchema,
  /** See `grpcFrameBlockDescriptionSchema` */
  sent_at: timeSchema,
});

export type GrpcLiveFramesDescription = z.infer<
  typeof grpcLiveFramesDescriptionSchema
>;

export const binaryUpMessageHeaderSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal(BinaryUpMessageType.GrpcFrameBlock),
    id: messageIdSchema,
    protocol_version: protocolVersionSchema,
    content: grpcFrameBlockDescriptionSchema,
  }),
  /** No id and no version: a message goes up some times each second */
  z.object({
    type: z.literal(BinaryUpMessageType.GrpcLiveFrames),
    content: grpcLiveFramesDescriptionSchema,
  }),
]);

export type BinaryUpMessageHeader = z.infer<typeof binaryUpMessageHeaderSchema>;

/** A header with the compressed frames */
export type BinaryUpMessage = BinaryUpMessageHeader & {
  /** Empty for a block without frames */
  readonly frames: Uint8Array;
};

export type BinaryUpMessageOfType<Type extends BinaryUpMessageType> = Extract<
  BinaryUpMessage,
  { readonly type: Type }
>;

export type BinaryUpMessageParseResult =
  | { readonly success: true; readonly message: BinaryUpMessage }
  | {
      readonly success: false;
      /**
       * The id of a header with a valid envelope, thus the relay can refuse
       * the message with an `ack`
       */
      readonly messageId: string | null;
    };

/** What the relay needs of a header that does not match its schema */
const headerEnvelopeSchema = z.object({
  type: z.string(),
  id: messageIdSchema.optional(),
});

export const createBinaryUpMessage = (
  header: BinaryUpMessageHeader,
  frames: Uint8Array,
) => {
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const message = new Uint8Array(
    HEADER_LENGTH_BYTES + headerBytes.length + frames.length,
  );
  new DataView(message.buffer).setUint32(0, headerBytes.length, true);
  message.set(headerBytes, HEADER_LENGTH_BYTES);
  message.set(frames, HEADER_LENGTH_BYTES + headerBytes.length);
  return message;
};

/** Null when the bytes have no complete header */
const splitMessage = (message: Uint8Array) => {
  if (message.length < HEADER_LENGTH_BYTES) return null;

  const headerLength = new DataView(
    message.buffer,
    message.byteOffset,
    message.byteLength,
  ).getUint32(0, true);
  const framesStart = HEADER_LENGTH_BYTES + headerLength;
  if (headerLength > MAXIMUM_BINARY_HEADER_BYTES) return null;
  if (framesStart > message.length) return null;

  return {
    header: message.subarray(HEADER_LENGTH_BYTES, framesStart),
    frames: message.subarray(framesStart),
  };
};

const parseHeaderJson = (header: Uint8Array): unknown => {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(header));
  } catch {
    return undefined;
  }
};

/**
 * Reads one binary WebSocket message of a runtime. The relay service limits
 * the size of the message before (`RELAY_LIMITS.maximumMessageBytes`). The
 * frames are a view of the message, and stay compressed: the domain package
 * has no compression.
 */
export const parseBinaryUpMessage = (
  message: Uint8Array,
): BinaryUpMessageParseResult => {
  const fail = (messageId: string | null = null) =>
    ({ success: false, messageId }) as const;

  const parts = splitMessage(message);
  if (parts === null) return fail();

  const value = parseHeaderJson(parts.header);
  const envelope = headerEnvelopeSchema.safeParse(value);
  if (!envelope.success) return fail();

  const header = binaryUpMessageHeaderSchema.safeParse(value);
  const { frames } = parts;
  if (
    !header.success ||
    frames.length > GRPC_CONNECTOR.maximumBlockBytes ||
    // A message has bytes exactly when it has frames
    (header.data.content.frame_count === 0) !== (frames.length === 0)
  )
    return fail(envelope.data.id ?? null);

  return { success: true, message: { ...header.data, frames } };
};
