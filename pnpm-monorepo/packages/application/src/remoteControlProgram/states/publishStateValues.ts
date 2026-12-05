import type { Prisma } from "@sam-monorepo/database/client";
import {
  CAPABILITY_CATALOG,
  type ConnectorId,
  type CurrentState,
  type StateCapabilityId,
  type StateValue,
} from "@sam-monorepo/domain";
import { isDeepStrictEqual } from "node:util";
import type { ApplicationContext } from "../../context.js";
import { createStateHistoryRow } from "./stateHistory.js";
import {
  loadLastStateUploads,
  type LastStateUpload,
  type StateUploadKey,
  type StateUploadMemory,
  type StateUploadWrite,
} from "./stateUploadMemory.js";

/** A value that the relay derived from an upload, with its context (principle 13) */
export interface DerivedStateValue {
  readonly stateValue: StateValue;
  readonly connectorVersion: number;
  /** The version of the mapping of the gRPC frames that derived the value */
  readonly mappingVersion: number;
  readonly gameEnvironment: string | null;
  readonly gameBuild: string | null;
  /**
   * The time of the observation, in the range from the stale time of the
   * capability to the arrival (see "Time" of
   * `docs/remote-control-program/README.md`)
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
  /**
   * A changed value before the end of `minimumValueIntervalMilliseconds`. It
   * waits for the end of the interval, when no newer value replaces it.
   */
  Waiting = "waiting",
  /**
   * The same value as the current state, before the end of
   * `maximumValueIntervalMilliseconds`
   */
  Unchanged = "unchanged",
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
  /** The values that did not go into the current state */
  readonly ignoredValues: IgnoredStateValue[];
  /**
   * The time when the next waiting value of the runtime is due (see
   * `publishWaitingStateValues()`). Null without a waiting value.
   */
  readonly nextWaitingValueDueAt: Date | null;
}

export interface PublishStateValuesInput {
  readonly ownerId: string;
  readonly runtimeId: string;
  readonly connectorId: ConnectorId;
  /** A maximum of one value for each capability */
  readonly values: readonly DerivedStateValue[];
  readonly memory: StateUploadMemory;
  /**
   * More writes of the same upload, for example the raw frame. They commit
   * together with the values.
   */
  readonly additionalWrites?: readonly Prisma.PrismaPromise<unknown>[];
}

type ValueDecision =
  | { readonly isAccepted: true; readonly isHistoryDue: boolean }
  | {
      readonly isAccepted: false;
      readonly reason: IgnoredStateValueReason;
      /** For `IgnoredStateValueReason.Waiting` */
      readonly dueAt: Date | null;
    };

/**
 * The timing of the values of one runtime and capability (see
 * `StateCapabilityDefinition`): a changed value at most once in the minimum
 * interval, an unchanged value again after the maximum interval
 */
const decide = (
  { stateValue, observedAt }: DerivedStateValue,
  { current, historyRecordedAt }: LastStateUpload,
  now: Date,
): ValueDecision => {
  const capability = CAPABILITY_CATALOG[stateValue.capability_id];
  const isHistoryDue =
    historyRecordedAt === null ||
    now.getTime() - historyRecordedAt.getTime() >=
      capability.historyIntervalMilliseconds;
  if (current === null) return { isAccepted: true, isHistoryDue };

  if (current.observedAt.getTime() >= observedAt.getTime())
    return {
      isAccepted: false,
      reason: IgnoredStateValueReason.Outdated,
      dueAt: null,
    };

  const isChanged = !isDeepStrictEqual(
    { capabilityVersion: current.capabilityVersion, value: current.value },
    {
      capabilityVersion: stateValue.capability_version,
      value: stateValue.value,
    },
  );
  const interval = isChanged
    ? capability.minimumValueIntervalMilliseconds
    : capability.maximumValueIntervalMilliseconds;
  const dueAt = new Date(current.receivedAt.getTime() + interval);
  if (now.getTime() >= dueAt.getTime())
    return { isAccepted: true, isHistoryDue };

  return isChanged
    ? { isAccepted: false, reason: IgnoredStateValueReason.Waiting, dueAt }
    : {
        isAccepted: false,
        reason: IgnoredStateValueReason.Unchanged,
        dueAt: null,
      };
};

/**
 * The pipeline of the states: stores the values that the relay derived from
 * the uploads of one runtime of the owner (`publishGrpcFrames()` and
 * `publishWaitingStateValues()`). The caller checks the permission, the
 * Unleash flag and the upload.
 *
 * Each accepted value replaces the current state of the owner, the
 * capability, the connector and the runtime. A value also goes into the
 * history when `historyIntervalMilliseconds` of the capability passed since
 * the last history row of the owner, the capability and the connector (of
 * all runtimes). The relay never changes or deletes a history row.
 *
 * The timing of the values applies to each runtime and capability: a changed
 * value goes into the current state when `minimumValueIntervalMilliseconds`
 * passed since the last accepted value, else it waits in the memory until
 * then (`IgnoredStateValueReason.Waiting`). A newer value replaces a waiting
 * value. An unchanged value goes into the current state again after
 * `maximumValueIntervalMilliseconds`: the keep-alive, thus a consumer can
 * tell a value without a change from a stale value. A value whose observation
 * is not newer than the current state of the runtime changes nothing (for
 * example a resend after a lost `ack`).
 *
 * The last uploads come from the memory. For the uploads that the memory does
 * not have (for example after a restart), the pipeline reads them from the
 * database. The time of the arrival is `context.now()`, the time of the
 * relay. The intervals use it. The logs get no values.
 */
export const publishStateValues = async (
  context: ApplicationContext,
  {
    ownerId,
    runtimeId,
    connectorId,
    values,
    memory,
    additionalWrites = [],
  }: PublishStateValuesInput,
): Promise<PublishedStateValues> => {
  const now = context.now();
  const toKey = (capabilityId: StateCapabilityId): StateUploadKey => ({
    ownerId,
    connectorId,
    capabilityId,
    runtimeId,
  });
  const uploadsByCapabilityId = await loadLastStateUploads(context, memory, {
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
  const writes = values.flatMap((derivedValue) => {
    const { stateValue, observedAt } = derivedValue;
    const { capability_id: capabilityId } = stateValue;
    const key = toKey(capabilityId);
    const decision = decide(
      derivedValue,
      uploadsByCapabilityId.get(capabilityId) ?? {
        historyRecordedAt: null,
        current: null,
      },
      now,
    );
    if (!decision.isAccepted) {
      ignoredValues.push({ capabilityId, reason: decision.reason });
      if (decision.dueAt !== null)
        memory.setWaitingValue(key, {
          value: derivedValue,
          dueAt: decision.dueAt,
        });
      // An outdated value does not replace a waiting value
      else if (decision.reason === IgnoredStateValueReason.Unchanged)
        memory.deleteWaitingValue(key);
      return [];
    }

    const { isHistoryDue } = decision;
    const rowContext = {
      connectorVersion: derivedValue.connectorVersion,
      capabilityVersion: stateValue.capability_version,
      mappingVersion: derivedValue.mappingVersion,
      value: stateValue.value,
      gameEnvironment: derivedValue.gameEnvironment,
      gameBuild: derivedValue.gameBuild,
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
      game_environment: derivedValue.gameEnvironment,
      game_build: derivedValue.gameBuild,
      owner_id: ownerId,
      connector_id: connectorId,
      received_at: now.toISOString(),
    });
    memoryWrites.push({
      capabilityId,
      write: {
        current: {
          observedAt,
          receivedAt: now,
          capabilityVersion: stateValue.capability_version,
          value: stateValue.value,
        },
        historyRecordedAt: isHistoryDue ? now : null,
      },
    });
    if (!isHistoryDue) return [currentStateWrite];

    historyCapabilityIds.push(capabilityId);
    return [
      currentStateWrite,
      createStateHistoryRow(context.prisma, stateValue, {
        ownerId,
        runtimeId,
        connectorId,
        connectorVersion: derivedValue.connectorVersion,
        mappingVersion: derivedValue.mappingVersion,
        gameEnvironment: derivedValue.gameEnvironment,
        gameBuild: derivedValue.gameBuild,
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
    for (const { capabilityId, write } of memoryWrites) {
      const key = toKey(capabilityId);
      memory.recordWrite(key, write);
      memory.deleteWaitingValue(key);
    }
  }

  return {
    states,
    historyCapabilityIds,
    ignoredValues,
    nextWaitingValueDueAt: memory.getNextWaitingValueDueAt(ownerId, runtimeId),
  };
};
