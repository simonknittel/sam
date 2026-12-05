import type { ConnectorId, StateCapabilityId } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import type { DerivedStateValue } from "./publishStateValues.js";

/** The current state of one runtime, as `publishStateValues()` compares it */
export interface RuntimeCurrentState {
  readonly observedAt: Date;
  /** The time of the arrival: the time when the relay accepted the value */
  readonly receivedAt: Date;
  readonly capabilityVersion: number;
  /** The value as the row has it. It is only compared, never read. */
  readonly value: unknown;
}

/**
 * What `publishStateValues()` compares before the write of a value of one
 * runtime
 */
export interface LastStateUpload {
  /**
   * The latest `historyRecordedAt` of the current states of all runtimes of
   * the owner, the capability and the connector. Null before the first
   * history row.
   */
  readonly historyRecordedAt: Date | null;
  /** Null when the runtime has no current state */
  readonly current: RuntimeCurrentState | null;
}

export interface StateUploadKey {
  readonly ownerId: string;
  readonly connectorId: ConnectorId;
  readonly capabilityId: StateCapabilityId;
  readonly runtimeId: string;
}

/** One value that `publishStateValues()` wrote */
export interface StateUploadWrite {
  readonly current: RuntimeCurrentState;
  /** Null when the value did not go into the history */
  readonly historyRecordedAt: Date | null;
}

/**
 * A changed value that came before the end of the minimum interval of its
 * capability. It goes into the current state at `dueAt`, when no newer value
 * replaced it.
 */
export interface WaitingStateValue {
  readonly value: DerivedStateValue;
  readonly dueAt: Date;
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

const getOrCreateRuntimeMap = <Value>(
  maps: Map<string, Map<string, Value>>,
  runtimeKey: string,
) => {
  let map = maps.get(runtimeKey);
  if (map === undefined) {
    map = new Map<string, Value>();
    maps.set(runtimeKey, map);
  }

  return map;
};

/**
 * The memory of the relay service for the uploads of the states (the port
 * `stateUploadMemory` of the context), thus an upload does not read the
 * database before its write:
 *
 * - The last upload of each runtime and capability (`publishStateValues()`).
 *   The first upload of each runtime, capability and connector reads it from
 *   the current states of the database. Then each write changes the memory
 *   after its commit.
 * - The time of the arrival of the last raw frame of each runtime
 *   (`publishGrpcFrames()`). The first frame batch of each runtime reads it
 *   from the raw frames of the database.
 * - The waiting values of each runtime. They are only in the memory: a
 *   waiting value that the memory forgets is lost, and the next newer value
 *   replaces it.
 *
 * The next upload reads a missing time again from the database, thus the
 * memory can forget a time at any time.
 *
 * The memory is correct only while one process writes the current states:
 * the relay service runs as one instance. After a restart, the memory is
 * empty. The relay service forgets the runtime when its connection closes,
 * thus the open connections bound the entries of the runtimes. The citizens
 * with an upload bound the history times: one for each owner, capability and
 * connector.
 */
export class StateUploadMemory {
  /** By `toHistoryKey()` */
  readonly #historyRecordedAtByKey = new Map<string, Date | null>();
  /** By `toRuntimeKey()`, then by `toStateKey()` */
  readonly #currentByRuntime = new Map<
    string,
    Map<string, RuntimeCurrentState | null>
  >();
  /** By `toRuntimeKey()`, then by `toStateKey()` */
  readonly #waitingByRuntime = new Map<
    string,
    Map<string, WaitingStateValue>
  >();
  /** By `toRuntimeKey()`. Null: the runtime has no raw frame. */
  readonly #rawFrameReceivedAtByRuntime = new Map<string, Date | null>();

  get(key: StateUploadKey): LastStateUpload | undefined {
    const historyRecordedAt = this.#historyRecordedAtByKey.get(
      toHistoryKey(key),
    );
    const current = this.#currentByRuntime
      .get(toRuntimeKey(key))
      ?.get(toStateKey(key));

    return historyRecordedAt === undefined || current === undefined
      ? undefined
      : { historyRecordedAt, current };
  }

  /**
   * Keeps the upload that `publishStateValues()` loaded from the database. A
   * different upload that loaded or wrote it in the meantime is newer.
   */
  setIfAbsent(key: StateUploadKey, upload: LastStateUpload) {
    const historyKey = toHistoryKey(key);
    if (!this.#historyRecordedAtByKey.has(historyKey))
      this.#historyRecordedAtByKey.set(historyKey, upload.historyRecordedAt);

    const currentByState = getOrCreateRuntimeMap(
      this.#currentByRuntime,
      toRuntimeKey(key),
    );
    const stateKey = toStateKey(key);
    if (!currentByState.has(stateKey))
      currentByState.set(stateKey, upload.current);
  }

  /** After the commit of the write. A missing upload stays missing. */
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

    const currentByState = this.#currentByRuntime.get(toRuntimeKey(key));
    const stateKey = toStateKey(key);
    if (currentByState?.has(stateKey))
      currentByState.set(stateKey, write.current);
  }

  /**
   * After a failed write: the transaction can have committed before the
   * error, thus the next upload reads the upload again
   */
  forget(key: StateUploadKey) {
    this.#historyRecordedAtByKey.delete(toHistoryKey(key));
    this.#currentByRuntime.get(toRuntimeKey(key))?.delete(toStateKey(key));
  }

  getWaitingValues(ownerId: string, runtimeId: string) {
    return Array.from(
      this.#waitingByRuntime
        .get(toRuntimeKey({ ownerId, runtimeId }))
        ?.values() ?? [],
    );
  }

  /** Replaces the waiting value of the capability */
  setWaitingValue(key: StateUploadKey, waiting: WaitingStateValue) {
    getOrCreateRuntimeMap(this.#waitingByRuntime, toRuntimeKey(key)).set(
      toStateKey(key),
      waiting,
    );
  }

  /** A newer value replaced the waiting value */
  deleteWaitingValue(key: StateUploadKey) {
    const runtimeKey = toRuntimeKey(key);
    const waitingByState = this.#waitingByRuntime.get(runtimeKey);
    waitingByState?.delete(toStateKey(key));
    if (waitingByState?.size === 0) this.#waitingByRuntime.delete(runtimeKey);
  }

  /** Null when no waiting value of the runtime is in the memory */
  getNextWaitingValueDueAt(ownerId: string, runtimeId: string) {
    const dueTimes = this.getWaitingValues(ownerId, runtimeId).map((waiting) =>
      waiting.dueAt.getTime(),
    );
    return dueTimes.length > 0 ? new Date(Math.min(...dueTimes)) : null;
  }

  /** Undefined when the memory does not have the time */
  getRawFrameReceivedAt(ownerId: string, runtimeId: string) {
    return this.#rawFrameReceivedAtByRuntime.get(
      toRuntimeKey({ ownerId, runtimeId }),
    );
  }

  /**
   * Keeps the time that `publishGrpcFrames()` loaded from the database, or
   * the time of a raw frame after the commit of its write
   */
  setRawFrameReceivedAt(
    ownerId: string,
    runtimeId: string,
    receivedAt: Date | null,
  ) {
    this.#rawFrameReceivedAtByRuntime.set(
      toRuntimeKey({ ownerId, runtimeId }),
      receivedAt,
    );
  }

  /** After a failed write of a raw frame */
  forgetRawFrame(ownerId: string, runtimeId: string) {
    this.#rawFrameReceivedAtByRuntime.delete(
      toRuntimeKey({ ownerId, runtimeId }),
    );
  }

  /** When the connection of the runtime closes */
  forgetRuntime(ownerId: string, runtimeId: string) {
    const runtimeKey = toRuntimeKey({ ownerId, runtimeId });
    this.#currentByRuntime.delete(runtimeKey);
    this.#waitingByRuntime.delete(runtimeKey);
    this.#rawFrameReceivedAtByRuntime.delete(runtimeKey);
  }
}

/**
 * The last upload of each capability of one runtime. Reads the uploads that
 * are not in the memory from the current states, in one query.
 */
export const loadLastStateUploads = async (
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
): Promise<ReadonlyMap<StateCapabilityId, LastStateUpload>> => {
  const toKey = (capabilityId: StateCapabilityId) => ({
    ownerId,
    connectorId,
    capabilityId,
    runtimeId,
  });
  const uploadsByCapabilityId = new Map<StateCapabilityId, LastStateUpload>();
  for (const capabilityId of capabilityIds) {
    const upload = memory.get(toKey(capabilityId));
    if (upload) uploadsByCapabilityId.set(capabilityId, upload);
  }
  const missingCapabilityIds = capabilityIds.filter(
    (capabilityId) => !uploadsByCapabilityId.has(capabilityId),
  );
  if (missingCapabilityIds.length === 0) return uploadsByCapabilityId;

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
      capabilityVersion: true,
      value: true,
      observedAt: true,
      receivedAt: true,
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
    const ownRow = capabilityRows.find((row) => row.runtimeId === runtimeId);
    const loadedUpload: LastStateUpload = {
      historyRecordedAt:
        historyTimes.length > 0 ? new Date(Math.max(...historyTimes)) : null,
      current: ownRow
        ? {
            observedAt: ownRow.observedAt,
            receivedAt: ownRow.receivedAt,
            capabilityVersion: ownRow.capabilityVersion,
            value: ownRow.value,
          }
        : null,
    };
    const key = toKey(capabilityId);
    memory.setIfAbsent(key, loadedUpload);
    uploadsByCapabilityId.set(capabilityId, memory.get(key) ?? loadedUpload);
  }

  return uploadsByCapabilityId;
};
