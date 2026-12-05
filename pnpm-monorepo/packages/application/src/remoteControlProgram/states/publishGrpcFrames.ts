import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  announceContentSchema,
  CAPABILITY_CATALOG,
  ConnectorId,
  findGrpcFrameMapping,
  GRPC_CONNECTOR,
  grpcFramesContentSchema,
  isConnectorAnnounced,
  mapGrpcFrame,
  runtimeIdSchema,
  STATE_CAPABILITY_IDS,
  type GrpcFrameMapping,
  type GrpcFramesContent,
  type RefusedStateField,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { ForbiddenError } from "../../errors.js";
import { withSpan } from "../../withSpan.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import {
  publishStateValues,
  type DerivedStateValue,
  type PublishedStateValues,
} from "./publishStateValues.js";
import { StateUploadMemory } from "./stateUploadMemory.js";

export const publishGrpcFramesInputSchema = z.object({
  /** The runtime of the connection (`RuntimeConnection.runtimeId`) */
  runtime_id: runtimeIdSchema,
  /** The last announcement of the connection. Null before the first `announce`. */
  announcement: announceContentSchema.nullable(),
  /** The content of one `grpc_frames` message */
  content: grpcFramesContentSchema,
});

export type PublishGrpcFramesInput = z.output<
  typeof publishGrpcFramesInputSchema
>;

/**
 * The error codes of the `ack` of a refused message. `message_not_valid`:
 * the content does not match the schema of the protocol, or the relay does
 * not know the version of the connector. `capability_not_announced`: the
 * announcement does not contain the gRPC connector with the version.
 */
export type GrpcFramesRefusal =
  | AcknowledgementErrorCode.MessageNotValid
  | AcknowledgementErrorCode.CapabilityNotAnnounced;

/** What the relay did with the frames of an accepted message */
export interface GrpcFrameBatchResult {
  /**
   * The version of the mapping of the game version. Null: the frames gave no
   * values, because the batch has no game version, or no mapping applies to
   * it.
   */
  readonly mappingVersion: number | null;
  readonly frameCount: number;
  /** The frames that did not decode with the mapping. They gave no values. */
  readonly notDecodedFrameCount: number;
  /**
   * The fields that the schemas of the capabilities refused, one entry for
   * each frame. A refused field removes its part or its value.
   */
  readonly refusedFields: RefusedStateField[];
  /** False when the last raw frame of the runtime is too new */
  readonly isRawFrameStored: boolean;
}

export type PublishGrpcFramesOutput =
  | (PublishedStateValues & {
      readonly result: AcknowledgementResult.Accepted;
      readonly frames: GrpcFrameBatchResult;
    })
  | {
      readonly result: AcknowledgementResult.Refused;
      readonly errorCode: GrpcFramesRefusal;
    };

/**
 * The shortest stale time of the states. The relay moves the time of the
 * observation of a frame into it, like the time of a state (see "Time" of
 * `docs/remote-control-program/README.md`). Thus the values of a frame and
 * its raw frame have the same time, and the read of the last raw frame of a
 * runtime needs only the newest times.
 */
const MAXIMUM_FRAME_AGE_MILLISECONDS = Math.min(
  ...STATE_CAPABILITY_IDS.map(
    (capabilityId) => CAPABILITY_CATALOG[capabilityId].staleAfterMilliseconds,
  ),
);

/**
 * The desktop companion sends each frame within seconds of its arrival. A
 * time in the future or older than `MAXIMUM_FRAME_AGE_MILLISECONDS` thus
 * comes from a wrong clock of the machine. The time goes into the range from
 * this age to the arrival. A time in the range does not move, thus a resend
 * of the same frames gives outdated values.
 */
const getObservedAt = (reportedObservedAt: Date, now: Date) =>
  new Date(
    Math.min(
      now.getTime(),
      Math.max(
        reportedObservedAt.getTime(),
        now.getTime() - MAXIMUM_FRAME_AGE_MILLISECONDS,
      ),
    ),
  );

/** Null when the catalog and the announcement accept the batch */
const findContentProblem = (
  content: GrpcFramesContent,
  announcement: PublishGrpcFramesInput["announcement"],
): GrpcFramesRefusal | null => {
  if (content.connector_version > GRPC_CONNECTOR.version)
    return AcknowledgementErrorCode.MessageNotValid;

  return announcement !== null &&
    isConnectorAnnounced(
      announcement,
      ConnectorId.Grpc,
      content.connector_version,
    )
    ? null
    : AcknowledgementErrorCode.CapabilityNotAnnounced;
};

const refuse = (errorCode: GrpcFramesRefusal): PublishGrpcFramesOutput => ({
  result: AcknowledgementResult.Refused,
  errorCode,
});

interface DecodedFrame {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly observedAt: Date;
}

/**
 * The newest value of each capability in the frames (in the order of their
 * arrival), the frames that did not decode and the refused fields
 */
const deriveNewestValues = (
  mapping: GrpcFrameMapping,
  frames: readonly DecodedFrame[],
  content: GrpcFramesContent,
) => {
  const newestValues = new Map<StateCapabilityId, DerivedStateValue>();
  const notDecodedReasons: string[] = [];
  const refusedFields: RefusedStateField[] = [];

  for (const frame of frames) {
    const result = mapGrpcFrame(mapping, frame.bytes);
    if (!result.success) {
      notDecodedReasons.push(result.reason);
      continue;
    }

    refusedFields.push(...result.refusedFields);
    for (const stateValue of result.values)
      newestValues.set(stateValue.capability_id, {
        stateValue,
        connectorVersion: content.connector_version,
        mappingVersion: mapping.version,
        gameEnvironment: content.game_environment,
        gameBuild: content.game_build,
        observedAt: frame.observedAt,
      });
  }

  return {
    values: Array.from(newestValues.values()),
    notDecodedReasons,
    refusedFields,
  };
};

/**
 * The time of the arrival of the last raw frame of the runtime. Reads it
 * from the database when the memory does not have it.
 */
const loadRawFrameReceivedAt = async (
  context: ApplicationContext,
  memory: StateUploadMemory,
  {
    ownerId,
    runtimeId,
  }: { readonly ownerId: string; readonly runtimeId: string },
  now: Date,
) => {
  const knownReceivedAt = memory.getRawFrameReceivedAt(ownerId, runtimeId);
  if (knownReceivedAt !== undefined) return knownReceivedAt;

  // A raw frame within the interval has its observation within the frame age before its arrival. The time limits the read to the newest chunk of the hypertable.
  const row = await context.prisma.remoteControlProgramRawFrame.findFirst({
    where: {
      ownerId,
      runtimeId,
      observedAt: {
        gte: new Date(
          now.getTime() -
            GRPC_CONNECTOR.rawFrameIntervalMilliseconds -
            MAXIMUM_FRAME_AGE_MILLISECONDS,
        ),
      },
    },
    orderBy: { receivedAt: "desc" },
    select: { receivedAt: true },
  });
  const loadedReceivedAt = row?.receivedAt ?? null;
  // A different upload that loaded or wrote the time in the meantime has a newer time
  if (memory.getRawFrameReceivedAt(ownerId, runtimeId) === undefined)
    memory.setRawFrameReceivedAt(ownerId, runtimeId, loadedReceivedAt);
  return memory.getRawFrameReceivedAt(ownerId, runtimeId) ?? loadedReceivedAt;
};

const toUniqueRefusedFields = (refusedFields: readonly RefusedStateField[]) =>
  Array.from(
    new Map(
      refusedFields.map((refusedField) => [
        JSON.stringify([refusedField.capabilityId, refusedField.field]),
        refusedField,
      ]),
    ).values(),
  );

/**
 * Stores the frames of one `grpc_frames` message of a runtime of the actor
 * (the owner): the relay service calls it with the actor of the
 * `RuntimeConnection`. It checks the permission, the schema of the protocol,
 * the version of the connector, the announcement and the Unleash flag. The
 * relay service applies the rate limit of the frame batches
 * (`GRPC_CONNECTOR.minimumUploadIntervalMilliseconds`) and the runtime kind
 * before the call.
 *
 * The use case selects the mapping of the game version of the batch
 * (`findGrpcFrameMapping()`), derives the values of the states of each frame
 * and gives the newest value of each capability to the pipeline of the
 * states (`publishStateValues()`, with its timing of the values). A frame
 * that does not decode gives no values, and a field that the schema of its
 * capability refuses removes its part or its value. A batch without a game
 * version, or without a mapping of its game version, gives no values. The
 * log gets the reasons and the refused fields of a batch, without the frames
 * and without values.
 *
 * The use case also stores the newest frame of the batch as a raw frame,
 * when `GRPC_CONNECTOR.rawFrameIntervalMilliseconds` passed since the
 * arrival of the last raw frame of the runtime: also when the batch gives no
 * values. The raw frame commits together with the values. The time of the
 * last raw frame comes from `context.stateUploadMemory`, or from the
 * database.
 *
 * The time of the arrival is `context.now()`, the time of the relay. A time
 * of the observation after it becomes the time of the arrival, and a time
 * older than the shortest stale time of the states becomes the oldest time
 * within the stale time.
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen
 * (the relay service closes with `access_denied`), or when the switch of the
 * full Remote Control Program is off
 * (`RemoteControlProgramErrorMessage.ProgramTurnedOff`, the relay service
 * closes with `program_turned_off`)
 * @returns the `ack` of the message: accepted with the new current states,
 * or refused with the error code
 */
export const publishGrpcFrames = (
  context: ApplicationContext,
  actor: Actor,
  input: PublishGrpcFramesInput,
): Promise<PublishGrpcFramesOutput> =>
  withSpan(context, "publishGrpcFrames", async (span) => {
    const citizen = requireRemoteControlProgramUse(actor);

    const parsedContent = grpcFramesContentSchema.safeParse(input.content);
    if (!parsedContent.success)
      return refuse(AcknowledgementErrorCode.MessageNotValid);
    const content = parsedContent.data;

    const contentProblem = findContentProblem(content, input.announcement);
    if (contentProblem) return refuse(contentProblem);

    if (await context.isRemoteControlProgramTurnedOff())
      throw new ForbiddenError(
        RemoteControlProgramErrorMessage.ProgramTurnedOff,
      );

    const now = context.now();
    const owner = { ownerId: citizen.id, runtimeId: input.runtime_id };
    const frames = content.frames.map((frame): DecodedFrame => ({
      bytes: Uint8Array.from(Buffer.from(frame.bytes, "base64")),
      observedAt: getObservedAt(new Date(frame.observed_at), now),
    }));
    const mapping = findGrpcFrameMapping(content.game_version);
    const { values, notDecodedReasons, refusedFields } = mapping
      ? deriveNewestValues(mapping, frames, content)
      : { values: [], notDecodedReasons: [], refusedFields: [] };
    span.setAttributes({
      "remote_control_program.mapping_version": mapping?.version ?? "none",
      "remote_control_program.frame_count": frames.length,
      "remote_control_program.not_decoded_frame_count":
        notDecodedReasons.length,
      "remote_control_program.refused_field_count": refusedFields.length,
    });

    const logContext = {
      ownerCitizenId: citizen.id,
      runtimeId: input.runtime_id,
      gameVersion: content.game_version,
      mappingVersion: mapping?.version ?? null,
    };
    if (notDecodedReasons.length > 0)
      context.log.warn("Frames of an upload did not decode", {
        ...logContext,
        notDecodedFrameCount: notDecodedReasons.length,
        frameCount: frames.length,
        reasons: Array.from(new Set(notDecodedReasons)),
      });
    if (refusedFields.length > 0)
      context.log.warn(
        "The schemas refused fields of the frames of an upload",
        {
          ...logContext,
          refusedFields: toUniqueRefusedFields(refusedFields),
        },
      );

    const memory = context.stateUploadMemory ?? new StateUploadMemory();
    const lastRawFrameReceivedAt = await loadRawFrameReceivedAt(
      context,
      memory,
      owner,
      now,
    );
    const isRawFrameDue =
      lastRawFrameReceivedAt === null ||
      now.getTime() - lastRawFrameReceivedAt.getTime() >=
        GRPC_CONNECTOR.rawFrameIntervalMilliseconds;
    const newestFrame = frames.at(-1);
    const rawFrameWrites =
      isRawFrameDue && newestFrame
        ? [
            context.prisma.remoteControlProgramRawFrame.create({
              data: {
                ...owner,
                connectorVersion: content.connector_version,
                gameEnvironment: content.game_environment,
                gameBuild: content.game_build,
                gameVersion: content.game_version,
                observedAt: newestFrame.observedAt,
                receivedAt: now,
                bytes: newestFrame.bytes,
              },
              select: { id: true },
            }),
          ]
        : [];

    let published: PublishedStateValues;
    try {
      published = await publishStateValues(context, {
        ...owner,
        connectorId: ConnectorId.Grpc,
        values,
        memory,
        additionalWrites: rawFrameWrites,
      });
    } catch (error) {
      // The transaction can have committed before the error
      if (rawFrameWrites.length > 0)
        memory.forgetRawFrame(owner.ownerId, owner.runtimeId);
      throw error;
    }
    if (rawFrameWrites.length > 0)
      memory.setRawFrameReceivedAt(owner.ownerId, owner.runtimeId, now);

    span.setAttributes({
      "remote_control_program.raw_frame_stored": rawFrameWrites.length > 0,
      "remote_control_program.history_row_count":
        published.historyCapabilityIds.length,
      "remote_control_program.ignored_value_reasons":
        published.ignoredValues.map((ignoredValue) => ignoredValue.reason),
    });

    return {
      result: AcknowledgementResult.Accepted,
      ...published,
      frames: {
        mappingVersion: mapping?.version ?? null,
        frameCount: frames.length,
        notDecodedFrameCount: notDecodedReasons.length,
        refusedFields,
        isRawFrameStored: rawFrameWrites.length > 0,
      },
    };
  });
