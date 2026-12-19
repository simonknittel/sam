import {
  CAPABILITY_CATALOG,
  GRPC_CONNECTOR,
  grpcFrameBlockContentSchema,
  grpcFramesContentSchema,
  STATE_CAPABILITY_IDS,
  UpMessageType,
  type GrpcBlockFrame,
  type GrpcFrameBlockContent,
  type GrpcFramesContent,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { readGrpcFrameBlock } from "./grpcFrameBlocks.js";
import type { RuntimeUploadState } from "./stateUploadMemory.js";

/** The messages of the protocol with the frames of the gRPC connector */
export const grpcFrameMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal(UpMessageType.GrpcFrames),
    content: grpcFramesContentSchema,
  }),
  z.object({
    type: z.literal(UpMessageType.GrpcFrameBlock),
    content: grpcFrameBlockContentSchema,
  }),
]);

export type GrpcFrameMessage = z.output<typeof grpcFrameMessageSchema>;

/** The shortest stale time of the states */
export const GRPC_STALE_AFTER_MILLISECONDS = Math.min(
  ...STATE_CAPABILITY_IDS.map(
    (capabilityId) => CAPABILITY_CATALOG[capabilityId].staleAfterMilliseconds,
  ),
);

/**
 * A frame from the buffer of the desktop companion has a maximum age of
 * `bufferMilliseconds` before its upload. One minute more covers the time of
 * the upload.
 */
export const MAXIMUM_BUFFERED_FRAME_AGE_MILLISECONDS =
  GRPC_CONNECTOR.bufferMilliseconds + 60_000;

/**
 * Up to protocol 6, a frame with a time that is this much before the last
 * frame of the runtime is not a resend: the clock of the machine changed
 */
const MAXIMUM_RESEND_AGE_MILLISECONDS = 60_000;

export interface UploadedFrame {
  readonly bytes: Uint8Array<ArrayBuffer>;
  /** The time of the arrival at the desktop companion, on the clock of the relay */
  readonly observedAt: Date;
}

/** The new frames of one message. The relay did not store them yet. */
export interface GrpcFrameUpload {
  /** Null for a message of protocol 6 or lower */
  readonly stream: {
    readonly id: string;
    /** The number of the first frame of `frames` */
    readonly firstSequence: number;
    readonly nextSequence: number;
  } | null;
  readonly frames: readonly UploadedFrame[];
  /**
   * The last observation, also of a frame that is the same as the frame
   * before it. Null for a message without new frames and without a later
   * observation (a resend).
   */
  readonly observedUntil: Date | null;
  /**
   * False when the connector can have missed frames since the last message of
   * the runtime
   */
  readonly isContinuous: boolean;
  /**
   * True when the relay has the frame before this message. False for a new
   * call of `TelemetryStream`, and after missing frames.
   */
  readonly followsStoredFrame: boolean;
  /** For the next message (see `RuntimeUploadState`) */
  readonly clockDifferenceMilliseconds: number | null;
  /** For the next message of protocol 6 or lower (see `RuntimeUploadState`) */
  readonly lastReportedAt: Date | null;
}

type PreviousUpload = Pick<
  RuntimeUploadState,
  | "position"
  | "lastObservedAt"
  | "clockDifferenceMilliseconds"
  | "lastReportedAt"
>;

/**
 * Gives the times of the observations of a message on the clock of the relay
 * (see "Time" of `docs/architecture/remote-control-program/README.md`): not in
 * the future, not older than the maximum age of the message, and not before
 * the observation before it. Thus the times of a runtime never go back. Call
 * it in the order of the observations.
 */
const createObservedAtReader = ({
  now,
  maximumAgeMilliseconds,
  clockCorrectionMilliseconds,
  lastObservedAt,
}: {
  readonly now: Date;
  readonly maximumAgeMilliseconds: number;
  readonly clockCorrectionMilliseconds: number;
  readonly lastObservedAt: Date | null;
}) => {
  let lastTime = lastObservedAt?.getTime() ?? Number.NEGATIVE_INFINITY;

  return (reportedTime: number) => {
    lastTime = Math.min(
      now.getTime(),
      Math.max(
        reportedTime + clockCorrectionMilliseconds,
        now.getTime() - maximumAgeMilliseconds,
        lastTime,
      ),
    );
    return new Date(lastTime);
  };
};

const isWithinStaleTime = (lastObservedAt: Date | null, nextTime: Date) =>
  lastObservedAt !== null &&
  nextTime.getTime() - lastObservedAt.getTime() <=
    GRPC_STALE_AFTER_MILLISECONDS;

/**
 * Up to protocol 6, the message has no numbers of the frames: a resend has
 * the same times. The desktop companion sends each frame within seconds, thus
 * an older time is a wrong clock.
 */
const readFrames = (
  content: GrpcFramesContent,
  { lastObservedAt, lastReportedAt }: PreviousUpload,
  now: Date,
): GrpcFrameUpload => {
  const getObservedAt = createObservedAtReader({
    now,
    maximumAgeMilliseconds: GRPC_STALE_AFTER_MILLISECONDS,
    clockCorrectionMilliseconds: 0,
    lastObservedAt,
  });
  const isResend = (reportedTime: number) =>
    lastReportedAt !== null &&
    reportedTime <= lastReportedAt.getTime() &&
    reportedTime > lastReportedAt.getTime() - MAXIMUM_RESEND_AGE_MILLISECONDS;

  const newFrames = content.frames
    .map(({ bytes, observed_at }) => ({
      bytes: Uint8Array.from(Buffer.from(bytes, "base64")),
      reportedTime: Date.parse(observed_at),
    }))
    .filter(({ reportedTime }) => !isResend(reportedTime));
  const frames = newFrames.map(({ bytes, reportedTime }): UploadedFrame => ({
    bytes,
    observedAt: getObservedAt(reportedTime),
  }));
  const firstFrame = frames[0];
  const lastFrame = newFrames.at(-1);

  return {
    stream: null,
    frames,
    observedUntil: frames.at(-1)?.observedAt ?? null,
    isContinuous:
      firstFrame !== undefined &&
      isWithinStaleTime(lastObservedAt, firstFrame.observedAt),
    followsStoredFrame: true,
    clockDifferenceMilliseconds: null,
    lastReportedAt: lastFrame
      ? new Date(lastFrame.reportedTime)
      : lastReportedAt,
  };
};

const unpackBlock = async (
  content: GrpcFrameBlockContent,
): Promise<readonly GrpcBlockFrame[] | null> => {
  if (content.frame_count === 0) return [];

  let frames: readonly GrpcBlockFrame[];
  try {
    frames = await readGrpcFrameBlock(
      Buffer.from(content.frames, "base64"),
      content.frame_count,
    );
  } catch {
    return null;
  }

  return frames.length === content.frame_count &&
    frames.every(
      ({ bytes, offsetMilliseconds }, index) =>
        bytes.length <= GRPC_CONNECTOR.maximumFrameBytes &&
        offsetMilliseconds >= (frames[index - 1]?.offsetMilliseconds ?? 0),
    )
    ? frames
    : null;
};

const readBlock = async (
  content: GrpcFrameBlockContent,
  { position, lastObservedAt, ...previous }: PreviousUpload,
  now: Date,
): Promise<GrpcFrameUpload | null> => {
  const blockFrames = await unpackBlock(content);
  if (blockFrames === null) return null;

  // Contains the time of the delivery. A late delivery is a single event: the
  // next block only follows after the `ack`. Thus the block before it gives the
  // better difference.
  const clockDifferenceMilliseconds =
    now.getTime() - Date.parse(content.sent_at);
  const getObservedAt = createObservedAtReader({
    now,
    maximumAgeMilliseconds: MAXIMUM_BUFFERED_FRAME_AGE_MILLISECONDS,
    clockCorrectionMilliseconds: Math.min(
      clockDifferenceMilliseconds,
      previous.clockDifferenceMilliseconds ?? clockDifferenceMilliseconds,
    ),
    lastObservedAt,
  });

  const isSameStream = position?.streamId === content.stream_id;
  const expectedSequence = isSameStream
    ? position.nextSequence
    : content.first_sequence;
  const storedFrameCount = Math.min(
    Math.max(expectedSequence - content.first_sequence, 0),
    blockFrames.length,
  );
  const startedTime = Date.parse(content.started_at);
  const startedAt = getObservedAt(startedTime);
  const frames = blockFrames
    .slice(storedFrameCount)
    .map(({ bytes, offsetMilliseconds }): UploadedFrame => ({
      bytes,
      observedAt: getObservedAt(startedTime + offsetMilliseconds),
    }));

  const firstSequence = content.first_sequence + storedFrameCount;
  const nextSequence = firstSequence + frames.length;
  const isResend = frames.length === 0 && nextSequence < expectedSequence;
  const isOldFrames = blockFrames.length > 0 && frames.length === 0;
  const hasMissingFrames = content.first_sequence > expectedSequence;

  return {
    stream: {
      id: content.stream_id,
      firstSequence,
      nextSequence: Math.max(nextSequence, expectedSequence),
    },
    frames,
    observedUntil:
      isResend || isOldFrames
        ? null
        : getObservedAt(Date.parse(content.observed_until)),
    isContinuous:
      !hasMissingFrames &&
      isWithinStaleTime(lastObservedAt, frames[0]?.observedAt ?? startedAt),
    followsStoredFrame: isSameStream && !hasMissingFrames,
    clockDifferenceMilliseconds,
    lastReportedAt: null,
  };
};

/**
 * The new frames of a message, with the times of the relay. Null when the
 * block of the message is not valid.
 */
export const readGrpcFrameUpload = async (
  message: GrpcFrameMessage,
  previous: PreviousUpload,
  now: Date,
): Promise<GrpcFrameUpload | null> => {
  switch (message.type) {
    case UpMessageType.GrpcFrames:
      return readFrames(message.content, previous, now);
    case UpMessageType.GrpcFrameBlock:
      return readBlock(message.content, previous, now);
    default:
      throw new Error(
        `Unknown message: ${JSON.stringify(message satisfies never)}`,
      );
  }
};
