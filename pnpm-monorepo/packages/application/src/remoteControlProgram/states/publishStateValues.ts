import type { Prisma } from "@sam-monorepo/database/client";
import {
  CAPABILITY_CATALOG,
  type ConnectorId,
  type CurrentState,
  type StateCapabilityId,
  type StateValue,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import {
  createStateHistoryRow,
  type StateHistoryContext,
} from "./stateHistory.js";
import {
  loadStateUploadTimes,
  type StateUploadMemory,
  type StateUploadWrite,
} from "./stateUploadMemory.js";

/** The context of all values of one upload (principle 13) */
export type StateValueContext = Pick<
  StateHistoryContext,
  "connectorVersion" | "mappingVersion" | "gameEnvironment" | "gameBuild"
>;

/** A value that the relay derived from an upload */
export interface DerivedStateValue {
  readonly stateValue: StateValue;
  /**
   * The time of the observation, in the range from the shortest stale time
   * of all states to the arrival (see `getObservedAt()` of
   * `publishGrpcFrames.ts`)
   */
  readonly observedAt: Date;
}

/** Why the relay did not accept a value into the current state */
export enum IgnoredStateValueReason {
  /**
   * The current state of the runtime has the same or a newer observation,
   * for example a resend after a lost `ack`
   */
  Outdated = "outdated",
}

export interface IgnoredStateValue {
  readonly capabilityId: StateCapabilityId;
  readonly reason: IgnoredStateValueReason;
}

export interface PublishedStateValues {
  /** The new current states, for the delivery to the viewers */
  readonly states: CurrentState[];
  /** The capabilities whose value also went into the history */
  readonly historyCapabilityIds: StateCapabilityId[];
  /** The values that changed nothing */
  readonly ignoredValues: IgnoredStateValue[];
}

export interface PublishStateValuesInput {
  readonly ownerId: string;
  readonly runtimeId: string;
  readonly connectorId: ConnectorId;
  readonly valueContext: StateValueContext;
  /** A maximum of one value for each capability */
  readonly values: readonly DerivedStateValue[];
  /** The time of the arrival of the upload */
  readonly now: Date;
  readonly memory: StateUploadMemory;
  /**
   * More writes of the same upload, for example the raw frame. They commit
   * together with the values.
   */
  readonly additionalWrites?: readonly Prisma.PrismaPromise<unknown>[];
}

/**
 * The pipeline of the states: stores the values that the relay derived from
 * an upload of one runtime of the owner (`publishGrpcFrames()`). The caller
 * checks the permission, the Unleash flag and the upload.
 *
 * Each value replaces the current state of the owner, the capability, the
 * connector and the runtime. A value also goes into the history when
 * `historyIntervalMilliseconds` of the capability passed since the last
 * history row of the owner, the capability and the connector (of all
 * runtimes). The relay never changes or deletes a history row.
 *
 * A value changes nothing (`IgnoredStateValueReason`) when its observation
 * is not newer than the observation of the current state of the runtime (for
 * example a resend after a lost `ack`). Thus a resend does not change the
 * time of the arrival of an old value.
 *
 * The times of the current states come from the memory. For the times that
 * the memory does not have (for example after a restart), the pipeline reads
 * them from the database. The history interval uses the time of the arrival.
 * The logs get no values.
 */
export const publishStateValues = async (
  context: ApplicationContext,
  {
    ownerId,
    runtimeId,
    connectorId,
    valueContext,
    values,
    now,
    memory,
    additionalWrites = [],
  }: PublishStateValuesInput,
): Promise<PublishedStateValues> => {
  const toKey = (capabilityId: StateCapabilityId) => ({
    ownerId,
    connectorId,
    capabilityId,
    runtimeId,
  });
  const timesByCapabilityId = await loadStateUploadTimes(context, memory, {
    ownerId,
    connectorId,
    runtimeId,
    capabilityIds: values.map((value) => value.stateValue.capability_id),
  });

  const states: CurrentState[] = [];
  const historyCapabilityIds: StateCapabilityId[] = [];
  const ignoredValues: IgnoredStateValue[] = [];
  const memoryWrites: {
    readonly capabilityId: StateCapabilityId;
    readonly write: StateUploadWrite;
  }[] = [];
  const writes = values.flatMap(({ stateValue, observedAt }) => {
    const { capability_id: capabilityId } = stateValue;
    const times = timesByCapabilityId.get(capabilityId);
    const ownObservedAt = times?.observedAt ?? null;
    if (
      ownObservedAt !== null &&
      ownObservedAt.getTime() >= observedAt.getTime()
    ) {
      ignoredValues.push({
        capabilityId,
        reason: IgnoredStateValueReason.Outdated,
      });
      return [];
    }

    const lastHistoryRecordedAt = times?.historyRecordedAt ?? null;
    const isHistoryDue =
      lastHistoryRecordedAt === null ||
      now.getTime() - lastHistoryRecordedAt.getTime() >=
        CAPABILITY_CATALOG[capabilityId].historyIntervalMilliseconds;

    const rowContext = {
      ...valueContext,
      capabilityVersion: stateValue.capability_version,
      value: stateValue.value,
      observedAt,
      receivedAt: now,
    };
    const currentStateWrite =
      context.prisma.remoteControlProgramCurrentState.upsert({
        where: {
          ownerId_capabilityId_connectorId_runtimeId: {
            ownerId,
            capabilityId,
            connectorId,
            runtimeId,
          },
        },
        create: {
          ownerId,
          capabilityId,
          connectorId,
          runtimeId,
          ...rowContext,
          historyRecordedAt: isHistoryDue ? now : null,
        },
        update: {
          ...rowContext,
          ...(isHistoryDue && { historyRecordedAt: now }),
        },
        select: { id: true },
      });

    states.push({
      ...stateValue,
      observed_at: observedAt.toISOString(),
      game_environment: valueContext.gameEnvironment,
      game_build: valueContext.gameBuild,
      owner_id: ownerId,
      connector_id: connectorId,
      received_at: now.toISOString(),
    });
    memoryWrites.push({
      capabilityId,
      write: {
        observedAt,
        historyRecordedAt: isHistoryDue ? now : null,
      },
    });
    if (!isHistoryDue) return [currentStateWrite];

    historyCapabilityIds.push(capabilityId);
    return [
      currentStateWrite,
      createStateHistoryRow(context.prisma, stateValue, {
        ...valueContext,
        ownerId,
        runtimeId,
        connectorId,
        observedAt,
        receivedAt: now,
      }),
    ];
  });

  const allWrites = [...writes, ...additionalWrites];
  if (allWrites.length > 0) {
    // The current state and its history row commit together. Thus after a failed write, the resend of the runtime finds the same history interval.
    try {
      await context.prisma.$transaction(allWrites);
    } catch (error) {
      for (const { capabilityId } of memoryWrites)
        memory.forget(toKey(capabilityId));
      throw error;
    }
    for (const { capabilityId, write } of memoryWrites)
      memory.recordWrite(toKey(capabilityId), write);
  }

  return { states, historyCapabilityIds, ignoredValues };
};
