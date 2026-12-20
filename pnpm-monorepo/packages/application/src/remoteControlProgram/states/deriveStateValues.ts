import {
  CapabilityId,
  mapGrpcFrame,
  TrackedContractInFrame,
  type GrpcFrameMapping,
  type LifeEvent,
  type RefusedStateField,
  type StateValue,
  type TrackedContract,
} from "@sam-monorepo/domain";
import { createEventLoopPause } from "./eventLoopPause.js";
import type { UploadedFrame } from "./grpcFrameUpload.js";
import type { FrameTime } from "./runtimeClock.js";
import type { RuntimeUploadState } from "./stateUploadMemory.js";

/** What the game sends only in one frame, and the relay remembers */
type RememberedDetails = Pick<
  RuntimeUploadState,
  "trackedContract" | "lastLifeEvent"
>;

/** A detail with the frame that told it */
export interface FrameDetail<Value> {
  readonly value: Value;
  readonly frameTime: FrameTime;
}

/** The details that the frames of one message tell. Null: no frame tells it. */
export interface DeterminedDetails {
  readonly trackedContract: FrameDetail<TrackedContract | null> | null;
  readonly lastLifeEvent: FrameDetail<LifeEvent | null> | null;
}

/** The values of the states at one time */
export interface StateObservation {
  readonly values: readonly StateValue[];
  readonly observedAt: Date;
  /** The frame with the values */
  readonly frameTime: FrameTime;
}

/**
 * The details of the tracked contract after a frame. The game sends them
 * only in the one frame where the player started to track it (see
 * `TrackedContractInFrame`). A frame of the same contract without details
 * keeps them (decision 66).
 */
const getTrackedContractAfterFrame = (
  values: readonly StateValue[],
  trackedContractInFrame: TrackedContractInFrame,
  remembered: TrackedContract | null,
): TrackedContract | null => {
  switch (trackedContractInFrame) {
    case TrackedContractInFrame.None:
      return null;

    case TrackedContractInFrame.Details: {
      const playerStatus = values.find(
        (stateValue) => stateValue.capability_id === CapabilityId.PlayerStatus,
      );
      return playerStatus?.capability_id === CapabilityId.PlayerStatus
        ? playerStatus.value.tracked_contract
        : null;
    }

    case TrackedContractInFrame.WithoutDetails:
      return remembered;

    default:
      throw new Error(
        `Unknown tracked contract: ${trackedContractInFrame satisfies never}`,
      );
  }
};

/**
 * The last life event after a frame. The game sends each life event only in
 * the one frame where it happened (decision 70).
 *
 * A frame without the player (the main menu, or a game that loads) clears
 * it: the game gives no spawn event when the player joins a server, thus a
 * player who left the game while dead would stay dead in the next session.
 */
const getLifeEventAfterFrame = (
  {
    lifeEvent,
    hasPlayer,
  }: { readonly lifeEvent: number | null; readonly hasPlayer: boolean },
  observedAt: Date,
  remembered: LifeEvent | null,
): LifeEvent | null => {
  if (lifeEvent !== null)
    return { type: lifeEvent, occurred_at: observedAt.toISOString() };
  return hasPlayer ? remembered : null;
};

/** Only the value of `player_status` has remembered details */
export const addRememberedDetails = (
  stateValue: StateValue,
  { trackedContract, lastLifeEvent }: RememberedDetails,
): StateValue =>
  stateValue.capability_id === CapabilityId.PlayerStatus
    ? {
        ...stateValue,
        value: {
          ...stateValue.value,
          tracked_contract: trackedContract,
          last_life_event: lastLifeEvent,
        },
      }
    : stateValue;

/**
 * The values of each frame, in the order of the frames. Each frame changes
 * the remembered details for the next frames. A frame that does not decode
 * gives no values, and a field that its schema refuses removes its part or
 * its value.
 */
export const deriveStateObservations = async (
  mapping: GrpcFrameMapping,
  frames: readonly UploadedFrame[],
  remembered: RememberedDetails,
) => {
  let details = remembered;
  let determinedDetails: DeterminedDetails = {
    trackedContract: null,
    lastLifeEvent: null,
  };
  const observations: StateObservation[] = [];
  const notDecodedReasons: string[] = [];
  const refusedFields: RefusedStateField[] = [];

  const pauseIfNecessary = createEventLoopPause();
  for (const { bytes, observedAt, frameTime } of frames) {
    await pauseIfNecessary();

    const result = mapGrpcFrame(mapping, bytes);
    if (!result.success) {
      notDecodedReasons.push(result.reason);
      continue;
    }

    refusedFields.push(...result.refusedFields);
    details = {
      trackedContract: getTrackedContractAfterFrame(
        result.values,
        result.trackedContract,
        details.trackedContract,
      ),
      lastLifeEvent: getLifeEventAfterFrame(
        result,
        observedAt,
        details.lastLifeEvent,
      ),
    };
    determinedDetails = {
      trackedContract:
        result.trackedContract === TrackedContractInFrame.WithoutDetails
          ? determinedDetails.trackedContract
          : { value: details.trackedContract, frameTime },
      lastLifeEvent:
        result.lifeEvent === null && result.hasPlayer
          ? determinedDetails.lastLifeEvent
          : { value: details.lastLifeEvent, frameTime },
    };

    const frameDetails = details;
    observations.push({
      values: result.values.map((stateValue) =>
        addRememberedDetails(stateValue, frameDetails),
      ),
      observedAt,
      frameTime,
    });
  }

  return {
    observations,
    details,
    determinedDetails,
    notDecodedReasons,
    refusedFields,
  };
};

/**
 * The values of a frame that the relay stored before its restart. The
 * details are from after the frame, thus the events of the frame do not
 * apply again.
 */
export const deriveStoredFrameValues = (
  mapping: GrpcFrameMapping,
  bytes: Uint8Array,
  details: RememberedDetails,
): readonly StateValue[] | null => {
  const result = mapGrpcFrame(mapping, bytes);
  return result.success
    ? result.values.map((stateValue) =>
        addRememberedDetails(stateValue, details),
      )
    : null;
};
