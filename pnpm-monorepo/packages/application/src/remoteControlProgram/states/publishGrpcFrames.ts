import type { Prisma } from "@sam-monorepo/database/client";
import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  announceContentSchema,
  ConnectorId,
  findGrpcFrameMapping,
  runtimeIdSchema,
  StateFieldRecorder,
  type CurrentState,
  type GrpcFrameMapping,
  type RefusedStateField,
  type StateCapabilityId,
  type StateFieldChange,
} from "@sam-monorepo/domain";
import { randomUUID } from "node:crypto";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { withSpan } from "../../withSpan.js";
import {
  deriveStateObservations,
  deriveStoredFrameValues,
  type DeterminedDetails,
  type StateObservation,
} from "./deriveStateValues.js";
import { createEventLoopPause } from "./eventLoopPause.js";
import { createGrpcFrameBlock } from "./grpcFrameBlocks.js";
import {
  checkGrpcUpload,
  grpcFrameBlockMessageSchema,
  MAXIMUM_BUFFERED_FRAME_AGE_MILLISECONDS,
  readGrpcFrameUpload,
  type GrpcFrameBlockMessage,
  type GrpcFramesRefusal,
  type GrpcFrameUpload,
} from "./grpcFrameUpload.js";
import { mergeNewestStates } from "./newestStates.js";
import { FrameLane, UNKNOWN_FRAME_TIME } from "./runtimeClock.js";
import {
  loadRuntimeUploadState,
  type RuntimeOwner,
  type RuntimeUploadState,
  type StateUploadMemory,
} from "./stateUploadMemory.js";
import {
  createFieldHistoryRows,
  getNewestValues,
  isStaleValue,
  writeCurrentState,
  type ObservedStateValue,
  type StateValueContext,
} from "./stateUploadWrites.js";

/**
 * The rows of the history of one upload with a maximum of
 * `GRPC_CONNECTOR.maximumFramesPerBlock` frames. The first frame of a session
 * gives approximately 200 rows, each other frame of the game some rows.
 */
const MAXIMUM_HISTORY_ROWS_PER_UPLOAD = 10_000;

/** One write of the transaction of an upload */
type UploadWrite = (transaction: Prisma.TransactionClient) => Promise<unknown>;

export const publishGrpcFramesInputSchema = z.object({
  /** The runtime of the connection (`RuntimeConnection.runtimeId`) */
  runtime_id: runtimeIdSchema,
  /** The last announcement of the connection. Null before the first `announce`. */
  announcement: announceContentSchema.nullable(),
  /** The content and the frames of one `grpc_frame_block` message */
  message: grpcFrameBlockMessageSchema,
});

export type PublishGrpcFramesInput = z.output<
  typeof publishGrpcFramesInputSchema
>;

/** What the relay did with the frames of an accepted message */
export interface GrpcFrameUploadResult {
  /**
   * The version of the mapping of the game version. Null: the frames gave no
   * values, because the message has no game version, or no mapping applies to
   * it.
   */
  readonly mappingVersion: number | null;
  /** The frames that the relay did not store before */
  readonly frameCount: number;
  /** The frames that did not decode with the mapping. They gave no values. */
  readonly notDecodedFrameCount: number;
  /**
   * The fields that the schemas of the capabilities refused, one entry for
   * each frame. A refused field removes its part or its value.
   */
  readonly refusedFields: readonly RefusedStateField[];
}

export interface PublishedStates {
  /** The new current states, for the delivery to the viewers */
  readonly states: readonly CurrentState[];
  /**
   * The states whose newest value did not become the current state, because
   * it is older than the stale time: the frames waited at the desktop
   * companion for the connection
   */
  readonly staleCapabilityIds: readonly StateCapabilityId[];
  /** The new rows of the history of the fields, by their state */
  readonly historyRowCounts: ReadonlyMap<StateCapabilityId, number>;
}

export type PublishGrpcFramesOutput =
  | (PublishedStates & {
      readonly result: AcknowledgementResult.Accepted;
      readonly frames: GrpcFrameUploadResult;
    })
  | {
      readonly result: AcknowledgementResult.Refused;
      readonly errorCode: GrpcFramesRefusal;
    };

const refuse = (errorCode: GrpcFramesRefusal): PublishGrpcFramesOutput => ({
  result: AcknowledgementResult.Refused,
  errorCode,
});

const toUniqueRefusedFields = (refusedFields: readonly RefusedStateField[]) =>
  Array.from(
    new Map(
      refusedFields.map((refusedField) => [
        JSON.stringify([
          refusedField.capabilityId,
          refusedField.field,
          refusedField.issueCode,
        ]),
        refusedField,
      ]),
    ).values(),
  );

const countByCapabilityId = (changes: readonly StateFieldChange[]) => {
  const counts = new Map<StateCapabilityId, number>();
  for (const { capabilityId } of changes)
    counts.set(capabilityId, (counts.get(capabilityId) ?? 0) + 1);
  return counts;
};

/**
 * The observations of an upload: the values of each new frame, and the
 * values of the last frame again at the end of the upload. The game repeated
 * this frame until then, thus its values are still the current values.
 */
const observeUpload = async (
  mapping: GrpcFrameMapping,
  upload: GrpcFrameUpload,
  previous: RuntimeUploadState,
) => {
  const derived = await deriveStateObservations(mapping, upload.frames, {
    // The player can have changed the contract in a frame that is missing
    trackedContract: upload.isContinuous ? previous.trackedContract : null,
    lastLifeEvent: previous.lastLifeEvent,
  });
  const { details } = derived;
  const firstFrame = upload.frames[0];
  const determinedDetails: DeterminedDetails = {
    ...derived.determinedDetails,
    trackedContract:
      derived.determinedDetails.trackedContract ??
      (!upload.isContinuous && firstFrame
        ? { value: null, frameTime: firstFrame.frameTime }
        : null),
  };

  let lastValues: StateObservation["values"] | null;
  if (upload.frames.length > 0)
    lastValues =
      derived.observations.length > 0 && derived.notDecodedReasons.length === 0
        ? (derived.observations.at(-1)?.values ?? null)
        : null;
  else if (!upload.followsStoredFrame) lastValues = null;
  else if (previous.lastValues !== null) lastValues = previous.lastValues;
  else
    lastValues =
      previous.lastFrameBytes !== null
        ? deriveStoredFrameValues(mapping, previous.lastFrameBytes, details)
        : null;

  const lastFrame = upload.frames.at(-1);
  const observations =
    lastValues !== null &&
    upload.observedUntil !== null &&
    (lastFrame === undefined || upload.observedUntil > lastFrame.observedAt)
      ? [
          ...derived.observations,
          {
            values: lastValues,
            observedAt: upload.observedUntil,
            frameTime:
              lastFrame?.frameTime ??
              previous.lastFrameTime ??
              UNKNOWN_FRAME_TIME,
          },
        ]
      : derived.observations;

  return { ...derived, determinedDetails, observations, lastValues };
};

/** Null when the observations give too many rows */
const recordChanges = async (
  recorder: StateFieldRecorder,
  observations: readonly StateObservation[],
) => {
  const changes: StateFieldChange[] = [];
  const pauseIfNecessary = createEventLoopPause();
  for (const { values, observedAt } of observations) {
    await pauseIfNecessary();
    changes.push(...recorder.observe(values, observedAt));
    if (changes.length > MAXIMUM_HISTORY_ROWS_PER_UPLOAD) return null;
  }

  return changes;
};

/** The period of the observations, and the rows of the history of the fields */
const recordObservations = async (
  runtime: RuntimeOwner,
  valueContext: StateValueContext,
  upload: GrpcFrameUpload,
  previous: RuntimeUploadState,
  observations: readonly StateObservation[],
) => {
  const firstObservation = observations[0];
  const lastObservation = observations.at(-1);
  if (!firstObservation || !lastObservation)
    return {
      period:
        upload.isContinuous && upload.followsStoredFrame
          ? previous.period
          : null,
      changes: [],
      writes: [],
      hasTooManyChanges: false,
    };

  const contextKey = JSON.stringify([
    valueContext.connectorVersion,
    valueContext.mappingVersion,
    valueContext.gameEnvironment,
    valueContext.gameBuild,
  ]);
  const previousPeriod =
    upload.isContinuous &&
    upload.followsStoredFrame &&
    previous.period?.contextKey === contextKey
      ? previous.period
      : null;
  let recorder = previousPeriod?.recorder.copy() ?? new StateFieldRecorder();
  let changes = await recordChanges(recorder, observations);
  const hasTooManyChanges = changes === null;
  if (changes === null) {
    recorder = new StateFieldRecorder();
    changes = recorder.observe(
      lastObservation.values,
      lastObservation.observedAt,
    );
  }
  const openPeriod = hasTooManyChanges ? null : previousPeriod;

  const periodId = openPeriod?.id ?? randomUUID();
  const endedAt = lastObservation.observedAt;
  const writePeriod: UploadWrite = (transaction) =>
    openPeriod
      ? transaction.remoteControlProgramObservationPeriod.updateMany({
          where: { id: periodId },
          data: { endedAt },
        })
      : transaction.remoteControlProgramObservationPeriod.createMany({
          data: {
            id: periodId,
            ...runtime,
            ...valueContext,
            connectorId: ConnectorId.Grpc,
            startedAt: hasTooManyChanges
              ? endedAt
              : firstObservation.observedAt,
            endedAt,
          },
        });
  const historyRows = createFieldHistoryRows(
    runtime.ownerId,
    periodId,
    changes,
  );
  const writeHistory: UploadWrite = (transaction) =>
    transaction.remoteControlProgramFieldHistory.createMany({
      data: historyRows,
    });

  return {
    period: { id: periodId, contextKey, recorder },
    changes,
    hasTooManyChanges,
    writes:
      historyRows.length > 0 ? [writePeriod, writeHistory] : [writePeriod],
  };
};

const createFrameBlockWrites = async (
  runtime: RuntimeOwner,
  { content }: GrpcFrameBlockMessage,
  { stream, frames }: GrpcFrameUpload,
  receivedAt: Date,
): Promise<UploadWrite[]> => {
  const startedAt = frames[0]?.observedAt;
  const endedAt = frames.at(-1)?.observedAt;
  if (!startedAt || !endedAt) return [];

  const block = await createGrpcFrameBlock(
    frames.map(({ bytes, observedAt }) => ({
      offsetMilliseconds: observedAt.getTime() - startedAt.getTime(),
      bytes,
    })),
  );
  return [
    (transaction) =>
      transaction.remoteControlProgramFrameBlock.createMany({
        data: {
          ...runtime,
          connectorVersion: content.connector_version,
          gameEnvironment: content.game_environment,
          gameBuild: content.game_build,
          gameVersion: content.game_version,
          streamId: stream.id,
          firstSequence: stream.firstSequence,
          frameCount: frames.length,
          startedAt,
          endedAt,
          receivedAt,
          block,
        },
      }),
  ];
};

/**
 * An interactive transaction, not `$transaction([...])`: Prisma keeps the
 * query plan of each batch with a different shape in its cache, also when the
 * batch has a `createMany`. The number of the history rows is different for
 * almost each upload, thus each upload would add a plan with all its rows
 * (some hundred KB), and the cache has a limit of 1,000 plans. Prisma does not
 * keep the plan of a `createMany` outside of a batch.
 */
const runUploadWrites = (
  { prisma }: ApplicationContext,
  writes: readonly UploadWrite[],
) =>
  prisma.$transaction(async (transaction) => {
    for (const write of writes) await write(transaction);
  });

/**
 * Stores the frames of one message of a runtime of the actor (the owner):
 * the relay service calls it with the actor of the `RuntimeConnection`. It
 * checks the message with `checkGrpcUpload()`. The relay service applies
 * the rate limit of the uploads
 * (`GRPC_CONNECTOR.minimumUploadIntervalMilliseconds`) and the runtime kind
 * before the call.
 *
 * One transaction writes:
 *
 * - The new frames, as one block, also when they give no values. A resend
 *   after a lost `ack` gives no new frames (see `readGrpcFrameUpload()`).
 * - The changes of the fields of the states, and their period. A period
 *   continues over the uploads of one stream without a gap (see "History" of
 *   `docs/architecture/remote-control-program/README.md`). An upload with
 *   too many changes gives only a new period with its last values.
 * - The newest value of each state as the current state, when it is not
 *   older than the stale time. An older value waited for the connection.
 *
 * The use case selects the mapping of the game version of the message
 * (`findGrpcFrameMapping()`), and derives the values of the states of each
 * frame. Without a mapping, the frames give no values. The log gets the
 * reasons of the frames that did not decode and the refused fields, without
 * the frames and without values.
 *
 * The time of the arrival is `context.now()`, the time of the relay. The
 * viewers get the newest states of this lane and of the live lane (see
 * `mergeNewestStates()`). The database gets the values of this message.
 *
 * @param memory The memory of the relay service. It keeps the state of the
 * runtime for its next upload.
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
  memory: StateUploadMemory,
): Promise<PublishGrpcFramesOutput> =>
  withSpan(context, "publishGrpcFrames", async (span) => {
    const checked = await checkGrpcUpload(
      context,
      actor,
      input,
      grpcFrameBlockMessageSchema,
      FrameLane.History,
    );
    if ("refusal" in checked) return refuse(checked.refusal);
    const { runtime, message } = checked;

    return memory.runExclusive(runtime, async () => {
      const now = context.now();
      const previous = await loadRuntimeUploadState(
        context,
        memory,
        runtime,
        new Date(now.getTime() - MAXIMUM_BUFFERED_FRAME_AGE_MILLISECONDS),
      );
      const upload = await readGrpcFrameUpload(
        message,
        previous,
        memory.getClock(runtime, now),
        now,
      );
      if (upload === null)
        return refuse(AcknowledgementErrorCode.MessageNotValid);

      const { content } = message;
      const { frames } = upload;
      const mapping = findGrpcFrameMapping(content.game_version);
      const { observations, details, notDecodedReasons, ...observed } = mapping
        ? await observeUpload(mapping, upload, previous)
        : {
            observations: [],
            details: { trackedContract: null, lastLifeEvent: null },
            determinedDetails: { trackedContract: null, lastLifeEvent: null },
            notDecodedReasons: [],
            refusedFields: [],
            lastValues: null,
          };
      const { determinedDetails, refusedFields, lastValues } = observed;
      span.setAttributes({
        "remote_control_program.mapping_version": mapping?.version ?? "none",
        "remote_control_program.frame_count": frames.length,
        "remote_control_program.not_decoded_frame_count":
          notDecodedReasons.length,
        "remote_control_program.refused_field_count": refusedFields.length,
      });

      const logContext = {
        ownerCitizenId: runtime.ownerId,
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

      const writes = await createFrameBlockWrites(
        runtime,
        message,
        upload,
        now,
      );
      const valueContext: StateValueContext | null = mapping && {
        connectorVersion: content.connector_version,
        mappingVersion: mapping.version,
        gameEnvironment: content.game_environment,
        gameBuild: content.game_build,
      };
      const newestValues: ObservedStateValue[] = [];
      const staleCapabilityIds: StateCapabilityId[] = [];
      let period = null;
      let changes: readonly StateFieldChange[] = [];

      if (valueContext) {
        const { hasTooManyChanges, ...recorded } = await recordObservations(
          runtime,
          valueContext,
          upload,
          previous,
          observations,
        );
        ({ period, changes } = recorded);
        writes.push(...recorded.writes);
        if (hasTooManyChanges)
          context.log.warn(
            "The history has only the last values of an upload with too many changes",
            logContext,
          );

        for (const value of getNewestValues(observations)) {
          if (isStaleValue(value, now)) {
            staleCapabilityIds.push(value.stateValue.capability_id);
            continue;
          }

          newestValues.push(value);
          writes.push((transaction) =>
            writeCurrentState(
              transaction,
              runtime,
              ConnectorId.Grpc,
              valueContext,
              value,
              now,
            ),
          );
        }
      }

      if (writes.length > 0)
        try {
          await runUploadWrites(context, writes);
        } catch (error) {
          memory.setAfterFailedWrite(runtime, previous, now);
          throw error;
        }

      // A resend changes nothing
      const { observedUntil } = upload;
      const states =
        valueContext && observedUntil !== null
          ? mergeNewestStates(
              memory,
              runtime,
              previous,
              { newestValues, determinedDetails, observedUntil, valueContext },
              now,
            )
          : [];
      memory.set(
        runtime,
        observedUntil !== null
          ? {
              position: {
                streamId: upload.stream.id,
                nextSequence: upload.stream.nextSequence,
              },
              lastObservedAt: observedUntil,
              ...details,
              lastValues,
              lastFrameBytes:
                frames.at(-1)?.bytes ??
                (upload.followsStoredFrame ? previous.lastFrameBytes : null),
              lastFrameTime:
                frames.at(-1)?.frameTime ??
                (upload.followsStoredFrame ? previous.lastFrameTime : null),
              period,
            }
          : previous,
        now,
      );

      const historyRowCounts = countByCapabilityId(changes);
      span.setAttributes({
        "remote_control_program.history_row_count": changes.length,
        "remote_control_program.stale_state_count": staleCapabilityIds.length,
      });

      return {
        result: AcknowledgementResult.Accepted,
        states,
        staleCapabilityIds,
        historyRowCounts,
        frames: {
          mappingVersion: mapping?.version ?? null,
          frameCount: frames.length,
          notDecodedFrameCount: notDecodedReasons.length,
          refusedFields,
        },
      };
    });
  });
