import type { Prisma } from "@sam-monorepo/database/client";
import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  announceContentSchema,
  CAPABILITY_CATALOG,
  CapabilityId,
  ConnectorId,
  findGrpcFrameMapping,
  GRPC_CONNECTOR,
  grpcFramesContentSchema,
  isConnectorAnnounced,
  mapGrpcFrame,
  runtimeIdSchema,
  STATE_CAPABILITY_IDS,
  TrackedContractInFrame,
  type GrpcFrameMapping,
  type GrpcFramesContent,
  type RefusedStateField,
  type StateCapabilityId,
  type StateValue,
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
import { loadLastLifeEvent, StateUploadMemory } from "./stateUploadMemory.js";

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
 * the content does not match the schema of the protocol, or the version of
 * the connector is not the version of the catalog. `capability_not_announced`:
 * the announcement does not contain the gRPC connector with the version.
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

/** The shortest stale time of the states (see `getObservedAt()`) */
const MAXIMUM_FRAME_AGE_MILLISECONDS = Math.min(
  ...STATE_CAPABILITY_IDS.map(
    (capabilityId) => CAPABILITY_CATALOG[capabilityId].staleAfterMilliseconds,
  ),
);

/**
 * The time of the observation of a frame, for its values and its raw frame
 * (see "Time" of `docs/architecture/remote-control-program/README.md`). The desktop
 * companion sends each frame within seconds of its arrival. A time in the
 * future or older than `MAXIMUM_FRAME_AGE_MILLISECONDS` thus comes from a
 * wrong clock of the machine. The time goes into the range from this age to
 * the arrival. A time in the range does not move, thus a resend of the same
 * frames gives outdated values and the same raw frame.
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
  if (content.connector_version !== GRPC_CONNECTOR.version)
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

interface RuntimeOwner {
  readonly ownerId: string;
  readonly runtimeId: string;
}

/**
 * The game sends the details of a tracked contract only in the one frame
 * where the player started to track it (see `TrackedContractInFrame`). The
 * memory keeps the last details of the runtime, and a frame of the same
 * tracked contract without details gets them (decision 66). Without details
 * in the memory, `tracked_contract` stays null. Each frame of a batch
 * changes the memory in the order of the frames.
 */
const applyTrackedContract = (
  memory: StateUploadMemory,
  { ownerId, runtimeId }: RuntimeOwner,
  values: readonly StateValue[],
  trackedContract: TrackedContractInFrame,
): StateValue[] => {
  const playerStatus = values.find(
    (stateValue) => stateValue.capability_id === CapabilityId.PlayerStatus,
  );

  switch (trackedContract) {
    case TrackedContractInFrame.None:
      memory.setTrackedContract(ownerId, runtimeId, null);
      return [...values];

    case TrackedContractInFrame.Details:
      memory.setTrackedContract(
        ownerId,
        runtimeId,
        playerStatus?.capability_id === CapabilityId.PlayerStatus
          ? playerStatus.value.tracked_contract
          : null,
      );
      return [...values];

    case TrackedContractInFrame.WithoutDetails: {
      const rememberedContract = memory.getTrackedContract(ownerId, runtimeId);
      return values.map((stateValue) =>
        stateValue.capability_id === CapabilityId.PlayerStatus
          ? {
              ...stateValue,
              value: {
                ...stateValue.value,
                tracked_contract: rememberedContract,
              },
            }
          : stateValue,
      );
    }

    default:
      throw new Error(
        `Unknown tracked contract: ${trackedContract satisfies never}`,
      );
  }
};

/**
 * The game sends each life event only in the one frame where it happened
 * (decision 70). The memory keeps the last life event of the runtime (see
 * `loadLastLifeEvent()`), and `player_status` of each frame gets it. Each
 * frame of a batch changes the memory in the order of the frames.
 *
 * A frame without the player (the main menu, or a game that loads) clears
 * it: the game gives no spawn event when the player joins a server, thus a
 * player who left the game while dead would stay dead in the next session.
 */
const applyLifeEvent = (
  memory: StateUploadMemory,
  { ownerId, runtimeId }: RuntimeOwner,
  values: readonly StateValue[],
  {
    lifeEvent,
    hasPlayer,
  }: { readonly lifeEvent: number | null; readonly hasPlayer: boolean },
  observedAt: Date,
): StateValue[] => {
  if (lifeEvent !== null)
    memory.setLastLifeEvent(ownerId, runtimeId, {
      type: lifeEvent,
      occurred_at: observedAt.toISOString(),
    });
  else if (!hasPlayer) memory.setLastLifeEvent(ownerId, runtimeId, null);
  const lastLifeEvent = memory.getLastLifeEvent(ownerId, runtimeId) ?? null;

  return values.map((stateValue) =>
    stateValue.capability_id === CapabilityId.PlayerStatus
      ? {
          ...stateValue,
          value: { ...stateValue.value, last_life_event: lastLifeEvent },
        }
      : stateValue,
  );
};

/**
 * The newest value of each capability in the frames (in the order of their
 * arrival), the frames that did not decode and the refused fields
 */
const deriveNewestValues = (
  mapping: GrpcFrameMapping,
  frames: readonly DecodedFrame[],
  memory: StateUploadMemory,
  owner: RuntimeOwner,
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
    const values = applyLifeEvent(
      memory,
      owner,
      applyTrackedContract(
        memory,
        owner,
        result.values,
        result.trackedContract,
      ),
      result,
      frame.observedAt,
    );
    for (const stateValue of values)
      newestValues.set(stateValue.capability_id, {
        stateValue,
        observedAt: frame.observedAt,
      });
  }

  return {
    values: Array.from(newestValues.values()),
    notDecodedReasons,
    refusedFields,
  };
};

/** A batch without a mapping gives no values of the states */
const storeRawFramesOnly = async (
  context: ApplicationContext,
  rawFrameWrites: readonly Prisma.PrismaPromise<unknown>[],
): Promise<PublishedStateValues> => {
  await context.prisma.$transaction([...rawFrameWrites]);
  return { states: [], historyCapabilityIds: [], ignoredValues: [] };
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
 * states (`publishStateValues()`). A frame that does not decode gives no
 * values, and a field that the schema of its capability refuses removes its
 * part or its value. A batch without a game version, or without a mapping of
 * its game version, gives no values. The log gets the reasons and the
 * refused fields of a batch, without the frames and without values. The
 * memory of the relay service (`context.stateUploadMemory`) gives the
 * details of the tracked contract to the frames without them (see
 * `applyTrackedContract()`), and the last life event to `player_status` of
 * each frame (see `applyLifeEvent()`).
 *
 * The use case also stores the newest frame of the batch as a raw frame, also
 * when the batch gives no values. The raw frame commits together with the
 * values. A raw frame with the time of the observation of a stored raw frame
 * of the runtime (a resend) is not stored again.
 *
 * The time of the arrival is `context.now()`, the time of the relay.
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
    const memory = context.stateUploadMemory ?? new StateUploadMemory();
    if (mapping) await loadLastLifeEvent(context, memory, owner, now);
    const { values, notDecodedReasons, refusedFields } = mapping
      ? deriveNewestValues(mapping, frames, memory, owner)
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

    const newestFrame = frames.at(-1);
    const rawFrameWrites = newestFrame
      ? [
          context.prisma.remoteControlProgramRawFrame.createMany({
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
            skipDuplicates: true,
          }),
        ]
      : [];
    const published =
      mapping === null
        ? await storeRawFramesOnly(context, rawFrameWrites)
        : await publishStateValues(context, {
            ...owner,
            connectorId: ConnectorId.Grpc,
            valueContext: {
              connectorVersion: content.connector_version,
              mappingVersion: mapping.version,
              gameEnvironment: content.game_environment,
              gameBuild: content.game_build,
            },
            values,
            now,
            memory,
            additionalWrites: rawFrameWrites,
          });

    span.setAttributes({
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
      },
    };
  });
