import {
  CapabilityId,
  ConnectorId,
  lifeEventSchema,
  PLAYER_STATUS_CAPABILITY,
  type LifeEvent,
  type StateFieldRecorder,
  type StateValue,
  type TrackedContract,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { ApplicationContext } from "../../context.js";
import { readGrpcFrameBlock } from "./grpcFrameBlocks.js";
import type { NewestStates } from "./newestStates.js";
import { RuntimeClock, type FrameTime } from "./runtimeClock.js";

export interface RuntimeOwner {
  readonly ownerId: string;
  readonly runtimeId: string;
}

/** The period of the last upload (`RemoteControlProgramObservationPeriod`) */
export interface OpenObservationPeriod {
  readonly id: string;
  /** The columns of the context of the period, as one text */
  readonly contextKey: string;
  readonly recorder: StateFieldRecorder;
}

/** What the next upload of a runtime needs from the uploads before it */
export interface RuntimeUploadState {
  /** Null before the first block, and for a runtime of protocol 6 or lower */
  readonly position: {
    readonly streamId: string;
    /** The number of the next frame that the relay did not store */
    readonly nextSequence: number;
  } | null;
  readonly lastObservedAt: Date | null;
  /**
   * The time of the last frame on the clock of the machine, to find a resend
   * of protocol 6 or lower
   */
  readonly lastReportedAt: Date | null;
  /**
   * The details of the tracked contract: the game sends them only in one
   * frame (decision 66). The database cannot give them again: the player can
   * have changed the contract in the meantime.
   */
  readonly trackedContract: TrackedContract | null;
  /** The game sends each life event only in one frame (decision 70) */
  readonly lastLifeEvent: LifeEvent | null;
  /** The values of the last frame. Null when the memory does not know them. */
  readonly lastValues: readonly StateValue[] | null;
  /** The last stored frame, when the memory does not know its values */
  readonly lastFrameBytes: Uint8Array<ArrayBuffer> | null;
  /** The last stored frame. Null when the memory does not know its time. */
  readonly lastFrameTime: FrameTime | null;
  /** Null: the next values start a period */
  readonly period: OpenObservationPeriod | null;
}

const toRuntimeKey = ({ ownerId, runtimeId }: RuntimeOwner) =>
  JSON.stringify([ownerId, runtimeId]);

interface RuntimeEntry {
  readonly state: RuntimeUploadState;
  /** False after a failed write: the database can have the write */
  readonly isPositionKnown: boolean;
  readonly usedAt: Date;
}

/** What both lanes of a runtime use (see `FrameLane`) */
interface SharedEntry {
  readonly clock: RuntimeClock;
  newestStates: NewestStates | null;
  usedAt: Date;
}

/**
 * The memory of the relay service for `publishGrpcFrames()` and
 * `publishLiveGrpcFrames()` (the port `stateUploadMemory` of the context). An
 * upload needs the state of its runtime after the upload before it. The memory
 * is correct only while one process stores the uploads: the relay service runs
 * as one instance. After a restart, the first upload of a runtime reads the
 * state from the database, and starts a new period.
 *
 * The two lanes run in parallel. Only the history lane changes the state of
 * the uploads (`set()`). Both lanes use the clock of the runtime and the
 * newest states for the viewers (see `mergeNewestStates()`).
 *
 * The memory keeps a runtime also after the end of its connection, because
 * the desktop companion continues its stream after a reconnect. The relay
 * service calls `removeIdle()` in an interval.
 */
export class StateUploadMemory {
  /** By `toRuntimeKey()` */
  readonly #runtimes = new Map<string, RuntimeEntry>();
  /** By `toRuntimeKey()` */
  readonly #shared = new Map<string, SharedEntry>();
  /** The last task of each runtime, by `toRuntimeKey()` */
  readonly #tasks = new Map<string, Promise<unknown>>();

  /**
   * Runs the uploads of one runtime one after the other. The old connection
   * of a runtime can have a running upload when the new connection starts.
   */
  async runExclusive<Result>(
    runtime: RuntimeOwner,
    task: () => Promise<Result>,
  ): Promise<Result> {
    const key = toRuntimeKey(runtime);
    const previousTask = this.#tasks.get(key) ?? Promise.resolve();
    const currentTask = previousTask.then(task, task);
    this.#tasks.set(key, currentTask);

    try {
      return await currentTask;
    } finally {
      if (this.#tasks.get(key) === currentTask) this.#tasks.delete(key);
    }
  }

  get(runtime: RuntimeOwner): Omit<RuntimeEntry, "usedAt"> | undefined {
    return this.#runtimes.get(toRuntimeKey(runtime));
  }

  getClock(runtime: RuntimeOwner, now: Date) {
    return this.#getShared(runtime, now).clock;
  }

  /** Null before the first message with values */
  getNewestStates(runtime: RuntimeOwner) {
    return this.#shared.get(toRuntimeKey(runtime))?.newestStates ?? null;
  }

  setNewestStates(
    runtime: RuntimeOwner,
    newestStates: NewestStates,
    now: Date,
  ) {
    this.#getShared(runtime, now).newestStates = newestStates;
  }

  #getShared(runtime: RuntimeOwner, now: Date) {
    const key = toRuntimeKey(runtime);
    let shared = this.#shared.get(key);
    if (!shared) {
      shared = { clock: new RuntimeClock(), newestStates: null, usedAt: now };
      this.#shared.set(key, shared);
    }

    shared.usedAt = now;
    return shared;
  }

  /** After the commit of an upload, or when an upload changed nothing */
  set(runtime: RuntimeOwner, state: RuntimeUploadState, now: Date) {
    this.#runtimes.set(toRuntimeKey(runtime), {
      state,
      isPositionKnown: true,
      usedAt: now,
    });
  }

  /**
   * After a failed write: the transaction can have committed before the
   * error, thus the next upload reads the position of the stream again
   */
  setAfterFailedWrite(
    runtime: RuntimeOwner,
    state: RuntimeUploadState,
    now: Date,
  ) {
    this.#runtimes.set(toRuntimeKey(runtime), {
      state: { ...state, period: null },
      isPositionKnown: false,
      usedAt: now,
    });
  }

  /**
   * When the connection of a runtime of protocol 6 or lower closes: it does
   * not send the frames from the time without a connection
   */
  forgetRuntime(runtime: RuntimeOwner) {
    const key = toRuntimeKey(runtime);
    this.#runtimes.delete(key);
    this.#shared.delete(key);
  }

  /** Removes the runtimes without an upload since the time */
  removeIdle(usedBefore: Date) {
    for (const entries of [this.#runtimes, this.#shared])
      for (const [key, { usedAt }] of entries)
        if (usedAt < usedBefore) entries.delete(key);
  }
}

/** The part of the value of `player_status` with the last life event */
const lastLifeEventValueSchema = z.object({
  last_life_event: lifeEventSchema.nullable(),
});

/**
 * The last life event in the current state of `player_status` of the runtime.
 * A current state of an older capability version has no life event.
 */
const findLastLifeEvent = async (
  { prisma }: Pick<ApplicationContext, "prisma">,
  { ownerId, runtimeId }: RuntimeOwner,
  observedSince: Date,
) => {
  const row = await prisma.remoteControlProgramCurrentState.findFirst({
    where: {
      ownerId,
      runtimeId,
      connectorId: ConnectorId.Grpc,
      capabilityId: CapabilityId.PlayerStatus,
      capabilityVersion: PLAYER_STATUS_CAPABILITY.version,
      observedAt: { gte: observedSince },
    },
    select: { value: true },
  });
  const value = lastLifeEventValueSchema.safeParse(row?.value);

  return value.success ? value.data.last_life_event : null;
};

const findLastFrameBlock = (
  { prisma }: Pick<ApplicationContext, "prisma">,
  { ownerId, runtimeId }: RuntimeOwner,
  observedSince: Date,
) =>
  prisma.remoteControlProgramFrameBlock.findFirst({
    where: { ownerId, runtimeId, startedAt: { gte: observedSince } },
    orderBy: [
      { startedAt: "desc" },
      { endedAt: "desc" },
      { receivedAt: "desc" },
    ],
    select: {
      streamId: true,
      firstSequence: true,
      frameCount: true,
      endedAt: true,
      block: true,
    },
  });

/**
 * The state of the runtime after its last upload. The memory gives it, or
 * the database when the memory does not know it.
 *
 * @param observedSince An older upload is from an earlier session of the
 * game. Its state does not apply.
 */
export const loadRuntimeUploadState = async (
  context: Pick<ApplicationContext, "prisma">,
  memory: StateUploadMemory,
  runtime: RuntimeOwner,
  observedSince: Date,
): Promise<RuntimeUploadState> => {
  const known = memory.get(runtime);
  if (known?.isPositionKnown) return known.state;

  const [lastBlock, lastLifeEvent] = await Promise.all([
    findLastFrameBlock(context, runtime, observedSince),
    known
      ? known.state.lastLifeEvent
      : findLastLifeEvent(context, runtime, observedSince),
  ]);
  const lastFrames = lastBlock ? await readGrpcFrameBlock(lastBlock.block) : [];

  return {
    position:
      lastBlock &&
      lastBlock.streamId !== null &&
      lastBlock.firstSequence !== null
        ? {
            streamId: lastBlock.streamId,
            nextSequence:
              Number(lastBlock.firstSequence) + lastBlock.frameCount,
          }
        : null,
    lastObservedAt: lastBlock?.endedAt ?? null,
    lastReportedAt: known?.state.lastReportedAt ?? null,
    trackedContract: known?.state.trackedContract ?? null,
    lastLifeEvent,
    lastValues: null,
    lastFrameBytes: lastFrames.at(-1)?.bytes ?? null,
    lastFrameTime: null,
    period: null,
  };
};
