import {
  CapabilityId,
  ConnectorId,
  lifeEventSchema,
  PLAYER_STATUS_CAPABILITY,
  type LifeEvent,
  type StateCapabilityId,
  type TrackedContract,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { ApplicationContext } from "../../context.js";

/**
 * The times of the current states that `publishStateValues()` compares
 * before the write of a value of one runtime
 */
export interface StateUploadTimes {
  /**
   * The latest `historyRecordedAt` of the current states of all runtimes of
   * the owner, the capability and the connector. Null before the first
   * history row.
   */
  readonly historyRecordedAt: Date | null;
  /**
   * The `observedAt` of the current state of the runtime. Null when the
   * runtime has no current state.
   */
  readonly observedAt: Date | null;
}

export interface StateUploadKey {
  readonly ownerId: string;
  readonly connectorId: ConnectorId;
  readonly capabilityId: StateCapabilityId;
  readonly runtimeId: string;
}

/** One value that `publishStateValues()` wrote */
export interface StateUploadWrite {
  readonly observedAt: Date;
  /** Null when the value did not go into the history */
  readonly historyRecordedAt: Date | null;
}

/** The history interval applies to all runtimes of an owner */
const toHistoryKey = ({ ownerId, connectorId, capabilityId }: StateUploadKey) =>
  JSON.stringify([ownerId, connectorId, capabilityId]);

const toRuntimeKey = ({
  ownerId,
  runtimeId,
}: Pick<StateUploadKey, "ownerId" | "runtimeId">) =>
  JSON.stringify([ownerId, runtimeId]);

const toStateKey = ({ connectorId, capabilityId }: StateUploadKey) =>
  JSON.stringify([connectorId, capabilityId]);

/**
 * The memory of the relay service for `publishStateValues()` (the port
 * `stateUploadMemory` of the context): the times of the current states, thus
 * an upload does not read them before its write. The first upload of each
 * runtime, capability and connector reads the times from the current states
 * of the database. Then each write changes the memory after its commit. The
 * next upload reads a missing time again from the database, thus the memory
 * can forget a time at any time.
 *
 * The memory is correct only while one process writes the current states:
 * the relay service runs as one instance. After a restart, the memory is
 * empty. The relay service forgets the times of a runtime when its
 * connection closes, thus the open connections bound the times of the
 * runtimes. The citizens with an upload bound the history times: one for
 * each owner, capability and connector.
 *
 * The memory also keeps the details of the tracked contract of each runtime:
 * the game sends them only in one frame (decision 66). Unlike the times, the
 * database cannot give them again: after a restart or a new connection, the
 * frames give no details until the player tracks a contract again.
 *
 * The memory also keeps the last life event of each runtime: the game sends
 * each event only in one frame (decision 70). Like the times, the first
 * upload of a runtime reads it from the current state of `player_status`
 * (see `loadLastLifeEvent()`).
 */
export class StateUploadMemory {
  /** By `toHistoryKey()` */
  readonly #historyRecordedAtByKey = new Map<string, Date | null>();
  /** By `toRuntimeKey()`, then by `toStateKey()` */
  readonly #observedAtByRuntime = new Map<string, Map<string, Date | null>>();
  /** By `toRuntimeKey()` */
  readonly #trackedContractByRuntime = new Map<string, TrackedContract>();
  /** By `toRuntimeKey()`. Null: the runtime has no life event. */
  readonly #lastLifeEventByRuntime = new Map<string, LifeEvent | null>();

  get(key: StateUploadKey): StateUploadTimes | undefined {
    const historyRecordedAt = this.#historyRecordedAtByKey.get(
      toHistoryKey(key),
    );
    const observedAt = this.#observedAtByRuntime
      .get(toRuntimeKey(key))
      ?.get(toStateKey(key));

    return historyRecordedAt === undefined || observedAt === undefined
      ? undefined
      : { historyRecordedAt, observedAt };
  }

  /**
   * Keeps the times that an upload loaded from the database. A different
   * upload that loaded or wrote the times in the meantime has newer times.
   */
  setIfAbsent(key: StateUploadKey, times: StateUploadTimes) {
    const historyKey = toHistoryKey(key);
    if (!this.#historyRecordedAtByKey.has(historyKey))
      this.#historyRecordedAtByKey.set(historyKey, times.historyRecordedAt);

    const runtimeKey = toRuntimeKey(key);
    const observedAtByState =
      this.#observedAtByRuntime.get(runtimeKey) ??
      new Map<string, Date | null>();
    const stateKey = toStateKey(key);
    if (!observedAtByState.has(stateKey))
      observedAtByState.set(stateKey, times.observedAt);
    this.#observedAtByRuntime.set(runtimeKey, observedAtByState);
  }

  /** After the commit of the write. A time that is missing stays missing. */
  recordWrite(key: StateUploadKey, write: StateUploadWrite) {
    const historyKey = toHistoryKey(key);
    const lastHistoryRecordedAt = this.#historyRecordedAtByKey.get(historyKey);
    if (
      write.historyRecordedAt !== null &&
      lastHistoryRecordedAt !== undefined &&
      (lastHistoryRecordedAt === null ||
        write.historyRecordedAt > lastHistoryRecordedAt)
    )
      this.#historyRecordedAtByKey.set(historyKey, write.historyRecordedAt);

    const observedAtByState = this.#observedAtByRuntime.get(toRuntimeKey(key));
    const stateKey = toStateKey(key);
    if (observedAtByState?.has(stateKey))
      observedAtByState.set(stateKey, write.observedAt);
  }

  /**
   * After a failed write: the transaction can have committed before the
   * error, thus the next upload reads the times again
   */
  forget(key: StateUploadKey) {
    this.#historyRecordedAtByKey.delete(toHistoryKey(key));
    this.#observedAtByRuntime.get(toRuntimeKey(key))?.delete(toStateKey(key));
  }

  /** The last details of the tracked contract of the runtime */
  getTrackedContract(ownerId: string, runtimeId: string) {
    return (
      this.#trackedContractByRuntime.get(
        toRuntimeKey({ ownerId, runtimeId }),
      ) ?? null
    );
  }

  /** Null forgets the details: the player tracks no contract */
  setTrackedContract(
    ownerId: string,
    runtimeId: string,
    trackedContract: TrackedContract | null,
  ) {
    const runtimeKey = toRuntimeKey({ ownerId, runtimeId });
    if (trackedContract === null)
      this.#trackedContractByRuntime.delete(runtimeKey);
    else this.#trackedContractByRuntime.set(runtimeKey, trackedContract);
  }

  /**
   * The last life event of the runtime. Undefined: the memory does not know
   * it, thus the upload reads it from the database.
   */
  getLastLifeEvent(ownerId: string, runtimeId: string) {
    return this.#lastLifeEventByRuntime.get(
      toRuntimeKey({ ownerId, runtimeId }),
    );
  }

  setLastLifeEvent(
    ownerId: string,
    runtimeId: string,
    lifeEvent: LifeEvent | null,
  ) {
    this.#lastLifeEventByRuntime.set(
      toRuntimeKey({ ownerId, runtimeId }),
      lifeEvent,
    );
  }

  /** When the connection of the runtime closes */
  forgetRuntime(ownerId: string, runtimeId: string) {
    const runtimeKey = toRuntimeKey({ ownerId, runtimeId });
    this.#observedAtByRuntime.delete(runtimeKey);
    this.#trackedContractByRuntime.delete(runtimeKey);
    this.#lastLifeEventByRuntime.delete(runtimeKey);
  }
}

/**
 * A current state with an older observation is from an earlier session of the
 * game: its life event does not apply to the new session. The time covers a
 * restart of the relay service and a new connection.
 */
const LIFE_EVENT_REUSE_MILLISECONDS = 10 * 60 * 1_000;

/** The part of the value of `player_status` with the last life event */
const lastLifeEventValueSchema = z.object({
  last_life_event: lifeEventSchema.nullable(),
});

/**
 * Puts the last life event of the runtime into the memory. When the memory
 * does not know it, the upload reads it from the current state of
 * `player_status` of the runtime, when its observation is recent (see
 * `LIFE_EVENT_REUSE_MILLISECONDS`). A current state of an older capability
 * version has no life event.
 */
export const loadLastLifeEvent = async (
  context: Pick<ApplicationContext, "prisma">,
  memory: StateUploadMemory,
  {
    ownerId,
    runtimeId,
  }: { readonly ownerId: string; readonly runtimeId: string },
  now: Date,
) => {
  if (memory.getLastLifeEvent(ownerId, runtimeId) !== undefined) return;

  const row = await context.prisma.remoteControlProgramCurrentState.findFirst({
    where: {
      ownerId,
      runtimeId,
      connectorId: ConnectorId.Grpc,
      capabilityId: CapabilityId.PlayerStatus,
      capabilityVersion: PLAYER_STATUS_CAPABILITY.version,
      observedAt: {
        gte: new Date(now.getTime() - LIFE_EVENT_REUSE_MILLISECONDS),
      },
    },
    select: { value: true },
  });
  const parsedValue = lastLifeEventValueSchema.safeParse(row?.value);

  // A different upload can have changed the memory in the meantime
  if (memory.getLastLifeEvent(ownerId, runtimeId) === undefined)
    memory.setLastLifeEvent(
      ownerId,
      runtimeId,
      parsedValue.success ? parsedValue.data.last_life_event : null,
    );
};

/**
 * The times of each capability for the upload of one runtime. Reads the
 * times that are not in the memory from the current states, in one query.
 */
export const loadStateUploadTimes = async (
  context: Pick<ApplicationContext, "prisma">,
  memory: StateUploadMemory,
  {
    ownerId,
    connectorId,
    runtimeId,
    capabilityIds,
  }: {
    readonly ownerId: string;
    readonly connectorId: ConnectorId;
    readonly runtimeId: string;
    readonly capabilityIds: readonly StateCapabilityId[];
  },
): Promise<ReadonlyMap<StateCapabilityId, StateUploadTimes>> => {
  const toKey = (capabilityId: StateCapabilityId) => ({
    ownerId,
    connectorId,
    capabilityId,
    runtimeId,
  });
  const timesByCapabilityId = new Map<StateCapabilityId, StateUploadTimes>();
  for (const capabilityId of capabilityIds) {
    const times = memory.get(toKey(capabilityId));
    if (times) timesByCapabilityId.set(capabilityId, times);
  }
  const missingCapabilityIds = capabilityIds.filter(
    (capabilityId) => !timesByCapabilityId.has(capabilityId),
  );
  if (missingCapabilityIds.length === 0) return timesByCapabilityId;

  // All runtimes of the owner, for the latest history row
  const rows = await context.prisma.remoteControlProgramCurrentState.findMany({
    where: {
      ownerId,
      connectorId,
      capabilityId: { in: missingCapabilityIds },
    },
    select: {
      runtimeId: true,
      capabilityId: true,
      observedAt: true,
      historyRecordedAt: true,
    },
  });

  for (const capabilityId of missingCapabilityIds) {
    const capabilityRows = rows.filter(
      (row) => row.capabilityId === capabilityId,
    );
    const historyTimes = capabilityRows.flatMap((row) =>
      row.historyRecordedAt ? [row.historyRecordedAt.getTime()] : [],
    );
    const loadedTimes: StateUploadTimes = {
      historyRecordedAt:
        historyTimes.length > 0 ? new Date(Math.max(...historyTimes)) : null,
      observedAt:
        capabilityRows.find((row) => row.runtimeId === runtimeId)?.observedAt ??
        null,
    };
    const key = toKey(capabilityId);
    memory.setIfAbsent(key, loadedTimes);
    timesByCapabilityId.set(capabilityId, memory.get(key) ?? loadedTimes);
  }

  return timesByCapabilityId;
};
