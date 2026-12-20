import {
  AcknowledgementErrorCode,
  CAPABILITY_CATALOG,
  ConnectorId,
  GRPC_CONNECTOR,
  grpcFrameBlockDescriptionSchema,
  grpcFramesContentSchema,
  grpcLiveFramesDescriptionSchema,
  isConnectorAnnounced,
  STATE_CAPABILITY_IDS,
  UpMessageType,
  type AnnounceContent,
  type GrpcBlockFrame,
  type GrpcFrameBlockDescription,
  type GrpcFramesContent,
  type GrpcLiveFramesDescription,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { readGrpcFrameBlock } from "./grpcFrameBlocks.js";
import {
  FrameLane,
  type FrameTime,
  type RuntimeClock,
} from "./runtimeClock.js";
import type { RuntimeUploadState } from "./stateUploadMemory.js";

/**
 * The compressed frames of a message. In protocol 8, they are bytes. In
 * protocol 7, the caller decodes the Base64 text of the block.
 */
const packedFramesSchema = z.custom<Uint8Array>(
  (value) =>
    value instanceof Uint8Array &&
    value.length <= GRPC_CONNECTOR.maximumBlockBytes,
);

/** The messages of the history lane with the frames of the gRPC connector */
export const grpcFrameMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal(UpMessageType.GrpcFrames),
    content: grpcFramesContentSchema,
  }),
  z.object({
    type: z.literal(UpMessageType.GrpcFrameBlock),
    content: grpcFrameBlockDescriptionSchema,
    /** Empty for a block without frames */
    frames: packedFramesSchema,
  }),
]);

export type GrpcFrameMessage = z.output<typeof grpcFrameMessageSchema>;

type GrpcFrameBlockMessage = Extract<
  GrpcFrameMessage,
  { readonly type: UpMessageType.GrpcFrameBlock }
>;

/** The message of the live lane with the frames of the gRPC connector */
export const grpcLiveFramesMessageSchema = z.object({
  content: grpcLiveFramesDescriptionSchema,
  frames: packedFramesSchema,
});

export type GrpcLiveFramesMessage = z.output<
  typeof grpcLiveFramesMessageSchema
>;

/**
 * The error codes of a refused message. `message_not_valid`: the content does
 * not match the schema of the protocol, the block is not valid, or the version
 * of the connector is not the version of the catalog.
 * `capability_not_announced`: the announcement does not contain the gRPC
 * connector with the version.
 */
export type GrpcFramesRefusal =
  | AcknowledgementErrorCode.MessageNotValid
  | AcknowledgementErrorCode.CapabilityNotAnnounced;

/** Null when the catalog and the announcement accept the connector of a message */
export const findGrpcContentProblem = (
  connectorVersion: number,
  announcement: AnnounceContent | null,
): GrpcFramesRefusal | null => {
  if (connectorVersion !== GRPC_CONNECTOR.version)
    return AcknowledgementErrorCode.MessageNotValid;

  return announcement !== null &&
    isConnectorAnnounced(announcement, ConnectorId.Grpc, connectorVersion)
    ? null
    : AcknowledgementErrorCode.CapabilityNotAnnounced;
};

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
  readonly frameTime: FrameTime;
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
  /** For the next message of protocol 6 or lower (see `RuntimeUploadState`) */
  readonly lastReportedAt: Date | null;
}

type PreviousUpload = Pick<
  RuntimeUploadState,
  "position" | "lastObservedAt" | "lastReportedAt"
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
  clock: RuntimeClock,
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
  const lastFrame = newFrames.at(-1);
  // The message has no `sent_at`, thus its times get no correction
  const epoch = lastFrame
    ? clock.observe(FrameLane.History, lastFrame.reportedTime, now).epoch
    : 0;
  const frames = newFrames.map(({ bytes, reportedTime }): UploadedFrame => ({
    bytes,
    observedAt: getObservedAt(reportedTime),
    frameTime: { epoch, milliseconds: reportedTime },
  }));
  const firstFrame = frames[0];

  return {
    stream: null,
    frames,
    observedUntil: frames.at(-1)?.observedAt ?? null,
    isContinuous:
      firstFrame !== undefined &&
      isWithinStaleTime(lastObservedAt, firstFrame.observedAt),
    followsStoredFrame: true,
    lastReportedAt: lastFrame
      ? new Date(lastFrame.reportedTime)
      : lastReportedAt,
  };
};

/** Null when the bytes are not the number of frames of the message */
const unpackFrames = async (
  packedFrames: Uint8Array,
  frameCount: number,
): Promise<readonly GrpcBlockFrame[] | null> => {
  if (frameCount === 0) return packedFrames.length === 0 ? [] : null;

  let frames: readonly GrpcBlockFrame[];
  try {
    frames = await readGrpcFrameBlock(packedFrames, frameCount);
  } catch {
    return null;
  }

  return frames.length === frameCount &&
    frames.every(
      ({ bytes, offsetMilliseconds }, index) =>
        bytes.length <= GRPC_CONNECTOR.maximumFrameBytes &&
        offsetMilliseconds >= (frames[index - 1]?.offsetMilliseconds ?? 0),
    )
    ? frames
    : null;
};

/** The frames of a block or of a live message, with the times of the relay */
const createFrameReader = (
  { started_at }: GrpcFrameBlockDescription | GrpcLiveFramesDescription,
  epoch: number,
  getObservedAt: (reportedTime: number) => Date,
) => {
  const startedTime = Date.parse(started_at);

  return ({ bytes, offsetMilliseconds }: GrpcBlockFrame): UploadedFrame => {
    const milliseconds = startedTime + offsetMilliseconds;
    return {
      bytes,
      observedAt: getObservedAt(milliseconds),
      frameTime: { epoch, milliseconds },
    };
  };
};

const readBlock = async (
  { content, frames: packedFrames }: GrpcFrameBlockMessage,
  { position, lastObservedAt }: PreviousUpload,
  clock: RuntimeClock,
  now: Date,
): Promise<GrpcFrameUpload | null> => {
  const blockFrames = await unpackFrames(packedFrames, content.frame_count);
  if (blockFrames === null) return null;

  const { epoch, differenceMilliseconds } = clock.observe(
    FrameLane.History,
    Date.parse(content.sent_at),
    now,
  );
  const getObservedAt = createObservedAtReader({
    now,
    maximumAgeMilliseconds: MAXIMUM_BUFFERED_FRAME_AGE_MILLISECONDS,
    clockCorrectionMilliseconds: differenceMilliseconds,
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
  const startedAt = getObservedAt(Date.parse(content.started_at));
  const frames = blockFrames
    .slice(storedFrameCount)
    .map(createFrameReader(content, epoch, getObservedAt));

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
  clock: RuntimeClock,
  now: Date,
): Promise<GrpcFrameUpload | null> => {
  switch (message.type) {
    case UpMessageType.GrpcFrames:
      return readFrames(message.content, previous, clock, now);
    case UpMessageType.GrpcFrameBlock:
      return readBlock(message, previous, clock, now);
    default:
      throw new Error(
        `Unknown message: ${JSON.stringify(message satisfies never)}`,
      );
  }
};

export interface GrpcLiveUpload {
  /** At least one */
  readonly frames: readonly UploadedFrame[];
  /** The time of the upload on the clock of the relay */
  readonly observedUntil: Date;
}

/**
 * The frames of a live message, with the times of the relay. The relay can
 * have the first frame already. Null when the frames are not valid.
 */
export const readGrpcLiveUpload = async (
  { content, frames: packedFrames }: GrpcLiveFramesMessage,
  clock: RuntimeClock,
  now: Date,
): Promise<GrpcLiveUpload | null> => {
  const liveFrames = await unpackFrames(packedFrames, content.frame_count);
  if (liveFrames === null) return null;

  const sentTime = Date.parse(content.sent_at);
  const { epoch, differenceMilliseconds } = clock.observe(
    FrameLane.Live,
    sentTime,
    now,
  );
  const getObservedAt = createObservedAtReader({
    now,
    maximumAgeMilliseconds: MAXIMUM_BUFFERED_FRAME_AGE_MILLISECONDS,
    clockCorrectionMilliseconds: differenceMilliseconds,
    lastObservedAt: null,
  });

  return {
    frames: liveFrames.map(createFrameReader(content, epoch, getObservedAt)),
    observedUntil: getObservedAt(sentTime),
  };
};
