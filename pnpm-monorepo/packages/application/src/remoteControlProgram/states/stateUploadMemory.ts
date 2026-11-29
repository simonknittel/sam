import type { ConnectorId, StateCapabilityId } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";

/**
 * The times of the current states of one owner, capability and connector
 * that `publishStateValues()` compares before its write
 */
export interface StateUploadTimes {
  /**
   * The latest `historyRecordedAt` of the current states of all runtimes.
   * Null before the first history row.
   */
  readonly historyRecordedAt: Date | null;
  /** The `observedAt` of the current state of each runtime */
  readonly observedAtByRuntimeId: ReadonlyMap<string, Date>;
}

export interface StateUploadKey {
  readonly ownerId: string;
  readonly connectorId: ConnectorId;
  readonly capabilityId: StateCapabilityId;
}

/** One value that `publishStateValues()` wrote */
export interface StateUploadWrite {
  readonly runtimeId: string;
  readonly observedAt: Date;
  /** Null when the value did not go into the history */
  readonly historyRecordedAt: Date | null;
}

const toMapKey = ({ ownerId, connectorId, capabilityId }: StateUploadKey) =>
  JSON.stringify([ownerId, connectorId, capabilityId]);

/**
 * The memory of the relay service for `publishStateValues()` (the port
 * `stateUploadMemory` of the context): the times of the current states, thus
 * an upload does not read them before its write. The first upload of each
 * owner, capability and connector reads the times from the current states
 * of the database. Then each write changes the memory after its commit.
 *
 * The memory is correct only while one process writes the current states:
 * the relay service runs as one instance. After a restart, the memory is
 * empty, and the next upload reads the times again. It keeps one entry for
 * each owner, capability and connector with an upload, thus the number of
 * citizens bounds it.
 */
export class StateUploadMemory {
  readonly #timesByKey = new Map<string, StateUploadTimes>();

  get(key: StateUploadKey) {
    return this.#timesByKey.get(toMapKey(key));
  }

  /**
   * Keeps the times that an upload loaded from the database. A different
   * upload that loaded or wrote the times in the meantime has newer times.
   */
  setIfAbsent(key: StateUploadKey, times: StateUploadTimes) {
    const mapKey = toMapKey(key);
    if (!this.#timesByKey.has(mapKey)) this.#timesByKey.set(mapKey, times);
  }

  /** After the commit of the write. Without times of the key, the next upload reads them again. */
  recordWrite(key: StateUploadKey, write: StateUploadWrite) {
    const mapKey = toMapKey(key);
    const times = this.#timesByKey.get(mapKey);
    if (!times) return;

    const isNewerHistoryRow =
      write.historyRecordedAt !== null &&
      (times.historyRecordedAt === null ||
        write.historyRecordedAt > times.historyRecordedAt);
    this.#timesByKey.set(mapKey, {
      historyRecordedAt: isNewerHistoryRow
        ? write.historyRecordedAt
        : times.historyRecordedAt,
      observedAtByRuntimeId: new Map(times.observedAtByRuntimeId).set(
        write.runtimeId,
        write.observedAt,
      ),
    });
  }

  /**
   * After a failed write: the transaction can have committed before the
   * error, thus the next upload reads the times again
   */
  forget(key: StateUploadKey) {
    this.#timesByKey.delete(toMapKey(key));
  }
}

/**
 * The times of each capability. Reads the times that are not in the memory
 * from the current states, in one query.
 */
export const loadStateUploadTimes = async (
  context: Pick<ApplicationContext, "prisma">,
  memory: StateUploadMemory,
  {
    ownerId,
    connectorId,
    capabilityIds,
  }: {
    readonly ownerId: string;
    readonly connectorId: ConnectorId;
    readonly capabilityIds: readonly StateCapabilityId[];
  },
): Promise<ReadonlyMap<StateCapabilityId, StateUploadTimes>> => {
  const toKey = (capabilityId: StateCapabilityId) => ({
    ownerId,
    connectorId,
    capabilityId,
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
      observedAtByRuntimeId: new Map(
        capabilityRows.map((row) => [row.runtimeId, row.observedAt]),
      ),
    };
    const key = toKey(capabilityId);
    memory.setIfAbsent(key, loadedTimes);
    timesByCapabilityId.set(capabilityId, memory.get(key) ?? loadedTimes);
  }

  return timesByCapabilityId;
};
