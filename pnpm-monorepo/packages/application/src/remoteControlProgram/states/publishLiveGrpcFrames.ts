import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  announceContentSchema,
  findGrpcFrameMapping,
  runtimeIdSchema,
  type CurrentState,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext, RelayLiveFrame } from "../../context.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import { deriveStateObservations } from "./deriveStateValues.js";
import {
  findGrpcContentProblem,
  grpcLiveFramesMessageSchema,
  MAXIMUM_BUFFERED_FRAME_AGE_MILLISECONDS,
  readGrpcLiveUpload,
  type GrpcFramesRefusal,
  type GrpcLiveFramesMessage,
  type GrpcLiveUpload,
} from "./grpcFrameUpload.js";
import { mergeNewestStates } from "./newestStates.js";
import {
  loadRuntimeUploadState,
  type RuntimeOwner,
  type StateUploadMemory,
} from "./stateUploadMemory.js";
import { getNewestValues, isStaleValue } from "./stateUploadWrites.js";

export const publishLiveGrpcFramesInputSchema = z.object({
  /** The runtime of the connection (`RuntimeConnection.runtimeId`) */
  runtime_id: runtimeIdSchema,
  /** The last announcement of the connection. Null before the first `announce`. */
  announcement: announceContentSchema.nullable(),
  /** The content and the frames of one `grpc_live_frames` message */
  message: grpcLiveFramesMessageSchema,
});

export type PublishLiveGrpcFramesInput = z.output<
  typeof publishLiveGrpcFramesInputSchema
>;

export type PublishLiveGrpcFramesOutput =
  | {
      readonly result: AcknowledgementResult.Accepted;
      /** The newest states, for the delivery to the viewers */
      readonly states: readonly CurrentState[];
      /** The last frame of the message, also when no mapping applies to it */
      readonly newestFrame: RelayLiveFrame;
    }
  | {
      readonly result: AcknowledgementResult.Refused;
      readonly errorCode: GrpcFramesRefusal;
    };

const deriveNewestStates = async (
  context: ApplicationContext,
  memory: StateUploadMemory,
  runtime: RuntimeOwner,
  { content }: GrpcLiveFramesMessage,
  { frames, observedUntil }: GrpcLiveUpload,
  now: Date,
): Promise<readonly CurrentState[]> => {
  const mapping = findGrpcFrameMapping(content.game_version);
  if (!mapping) return [];

  const { observations, determinedDetails, notDecodedReasons } =
    await deriveStateObservations(mapping, frames, {
      trackedContract: null,
      lastLifeEvent: null,
    });
  const lastObservation = observations.at(-1);
  if (!lastObservation) return [];

  // Only the first message after a restart of the relay reads the database
  const uploadState = memory.getNewestStates(runtime)
    ? { trackedContract: null, lastLifeEvent: null }
    : await loadRuntimeUploadState(
        context,
        memory,
        runtime,
        new Date(now.getTime() - MAXIMUM_BUFFERED_FRAME_AGE_MILLISECONDS),
      );

  return mergeNewestStates(
    memory,
    runtime,
    uploadState,
    {
      newestValues: getNewestValues(
        notDecodedReasons.length === 0
          ? [...observations, { ...lastObservation, observedAt: observedUntil }]
          : observations,
      ).filter((value) => !isStaleValue(value, now)),
      determinedDetails,
      observedUntil,
      valueContext: {
        connectorVersion: content.connector_version,
        mappingVersion: mapping.version,
        gameEnvironment: content.game_environment,
        gameBuild: content.game_build,
      },
    },
    now,
  );
};

/**
 * Derives the newest states from the frames of one message of the live lane,
 * for the delivery to the viewers. It checks the same conditions as
 * `publishGrpcFrames()`, but it writes nothing: the history lane sends the same
 * frames again, and stores them. A message can get lost, because the history
 * lane also corrects the states of the viewers (see `mergeNewestStates()`).
 *
 * The use case runs some times in each second for each owner with a viewer.
 * Thus it has no trace span, and it does not log the frames that did not
 * decode: the history lane logs them.
 *
 * @param memory The memory of the relay service, like for `publishGrpcFrames()`
 * @throws ForbiddenError like `publishGrpcFrames()`
 */
export const publishLiveGrpcFrames = async (
  context: ApplicationContext,
  actor: Actor,
  input: PublishLiveGrpcFramesInput,
  memory: StateUploadMemory,
): Promise<PublishLiveGrpcFramesOutput> => {
  const citizen = requireRemoteControlProgramUse(actor);

  const parsedMessage = grpcLiveFramesMessageSchema.safeParse(input.message);
  if (!parsedMessage.success)
    return {
      result: AcknowledgementResult.Refused,
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    };
  const message = parsedMessage.data;
  const { content } = message;

  const contentProblem = findGrpcContentProblem(
    content.connector_version,
    input.announcement,
  );
  if (contentProblem)
    return { result: AcknowledgementResult.Refused, errorCode: contentProblem };

  if (await context.isRemoteControlProgramTurnedOff())
    throw new ForbiddenError(RemoteControlProgramErrorMessage.ProgramTurnedOff);

  const now = context.now();
  const runtime = { ownerId: citizen.id, runtimeId: input.runtime_id };
  const upload = await readGrpcLiveUpload(
    message,
    memory.getClock(runtime, now),
    now,
  );
  const lastFrame = upload?.frames.at(-1);
  if (!upload || !lastFrame)
    return {
      result: AcknowledgementResult.Refused,
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    };

  return {
    result: AcknowledgementResult.Accepted,
    states: await deriveNewestStates(
      context,
      memory,
      runtime,
      message,
      upload,
      now,
    ),
    newestFrame: {
      bytes: lastFrame.bytes,
      runtimeId: input.runtime_id,
      connectorVersion: content.connector_version,
      gameEnvironment: content.game_environment,
      gameBuild: content.game_build,
      gameVersion: content.game_version,
      observedAt: lastFrame.observedAt,
      receivedAt: now,
    },
  };
};
