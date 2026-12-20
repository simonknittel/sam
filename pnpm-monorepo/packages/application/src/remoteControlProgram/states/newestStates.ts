import {
  ConnectorId,
  type CurrentState,
  type LifeEvent,
  type StateCapabilityId,
  type StateValue,
  type TrackedContract,
} from "@sam-monorepo/domain";
import {
  addRememberedDetails,
  type DeterminedDetails,
  type FrameDetail,
} from "./deriveStateValues.js";
import {
  isClearlyNewerFrame,
  isNewerFrame,
  UNKNOWN_FRAME_TIME,
  type FrameTime,
} from "./runtimeClock.js";
import type {
  RuntimeOwner,
  RuntimeUploadState,
  StateUploadMemory,
} from "./stateUploadMemory.js";
import {
  createCurrentState,
  type ObservedStateValue,
  type StateValueContext,
} from "./stateUploadWrites.js";

interface NewestValue {
  /** The details of `NewestStates` replace the details in it */
  readonly stateValue: StateValue;
  readonly frameTime: FrameTime;
  readonly valueContext: StateValueContext;
  /** In milliseconds, like `receivedAt` */
  readonly observedAt: number;
  readonly receivedAt: number;
}

/**
 * The newest values of one runtime for the viewers, from both lanes. A block
 * of the history lane arrives some seconds after the live messages with the
 * same frames, and a live message can get lost. Thus each value and each
 * detail keeps the time of its frame, and the newest frame wins.
 */
export interface NewestStates {
  readonly values: ReadonlyMap<StateCapabilityId, NewestValue>;
  readonly trackedContract: FrameDetail<TrackedContract | null>;
  readonly lastLifeEvent: FrameDetail<LifeEvent | null>;
}

/** What one message of a lane gives */
export interface ObservedMessage {
  /** The newest value of each state (`getNewestValues()`) */
  readonly newestValues: readonly ObservedStateValue[];
  readonly determinedDetails: DeterminedDetails;
  /** The end of the message: its last frame was the newest one until then */
  readonly observedUntil: Date;
  readonly valueContext: StateValueContext;
}

/** Keeps the detail of the same frame, thus the time of a life event does not move */
const getNewerDetail = <Value>(
  known: FrameDetail<Value>,
  determined: FrameDetail<Value> | null,
) =>
  determined !== null &&
  isClearlyNewerFrame(determined.frameTime, known.frameTime)
    ? determined
    : known;

/**
 * Merges one message of a lane into the newest states of the runtime, and
 * gives the current states of the states of the message for the viewers. A
 * state whose newest value is from the other lane also gets the time of the
 * arrival: the message shows that the game still runs. `observed_at` of a
 * state always increases, because a change for the viewers names its base by
 * this time.
 *
 * The function has no `await`, thus the two lanes cannot overwrite each other.
 *
 * @param uploadState The details for the first message of the runtime
 */
export const mergeNewestStates = (
  memory: StateUploadMemory,
  runtime: RuntimeOwner,
  uploadState: Pick<RuntimeUploadState, "trackedContract" | "lastLifeEvent">,
  {
    newestValues,
    determinedDetails,
    observedUntil,
    valueContext,
  }: ObservedMessage,
  now: Date,
): CurrentState[] => {
  const previous: NewestStates = memory.getNewestStates(runtime) ?? {
    values: new Map(),
    trackedContract: {
      value: uploadState.trackedContract,
      frameTime: UNKNOWN_FRAME_TIME,
    },
    lastLifeEvent: {
      value: uploadState.lastLifeEvent,
      frameTime: UNKNOWN_FRAME_TIME,
    },
  };
  const trackedContract = getNewerDetail(
    previous.trackedContract,
    determinedDetails.trackedContract,
  );
  const lastLifeEvent = getNewerDetail(
    previous.lastLifeEvent,
    determinedDetails.lastLifeEvent,
  );
  const values = new Map(previous.values);

  const states = newestValues.map(({ stateValue, frameTime, observedAt }) => {
    const known = values.get(stateValue.capability_id);
    const isNewer =
      known === undefined || isNewerFrame(frameTime, known.frameTime);
    const newest: NewestValue = {
      ...(isNewer ? { stateValue, frameTime, valueContext } : known),
      observedAt: Math.max(
        (isNewer ? observedAt : observedUntil).getTime(),
        (known?.observedAt ?? Number.NEGATIVE_INFINITY) + 1,
      ),
      receivedAt: Math.max(
        now.getTime(),
        known?.receivedAt ?? Number.NEGATIVE_INFINITY,
      ),
    };
    values.set(stateValue.capability_id, newest);

    return createCurrentState(
      runtime,
      ConnectorId.Grpc,
      newest.valueContext,
      {
        stateValue: addRememberedDetails(newest.stateValue, {
          trackedContract: trackedContract.value,
          lastLifeEvent: lastLifeEvent.value,
        }),
        observedAt: new Date(newest.observedAt),
      },
      new Date(newest.receivedAt),
    );
  });

  memory.setNewestStates(
    runtime,
    { values, trackedContract, lastLifeEvent },
    now,
  );
  return states;
};
