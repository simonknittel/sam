import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  announceContentSchema,
  CAPABILITY_CATALOG,
  CapabilityId,
  CONNECTOR_CATALOG,
  hasTrailingEntityId,
  isCapabilitySourceAnnounced,
  runtimeIdSchema,
  stateValuesContentSchema,
  type CurrentState,
  type StateCapabilityId,
  type StateValue,
  type StateValuesContent,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { ForbiddenError } from "../../errors.js";
import { withSpan } from "../../withSpan.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import { createStateHistoryRow } from "./stateHistory.js";
import {
  loadStateUploadTimes,
  StateUploadMemory,
  type StateUploadWrite,
} from "./stateUploadMemory.js";

export const publishStateValuesInputSchema = z.object({
  /** The runtime of the connection (`RuntimeConnection.runtimeId`) */
  runtime_id: runtimeIdSchema,
  /** The last announcement of the connection. Null before the first `announce`. */
  announcement: announceContentSchema.nullable(),
  /** The content of one `state_values` message */
  content: stateValuesContentSchema,
});

export type PublishStateValuesInput = z.output<
  typeof publishStateValuesInputSchema
>;

/**
 * The error codes of the `ack` of a refused message. `message_not_valid`:
 * the content does not match the schema of the catalog, the connector does
 * not supply a capability, or the relay does not know the version of the
 * connector. `capability_not_announced`: the announcement does not contain
 * the connector or a capability with their versions.
 */
export type StateValuesRefusal =
  | AcknowledgementErrorCode.MessageNotValid
  | AcknowledgementErrorCode.CapabilityNotAnnounced;

/** Why the relay ignored a value of an accepted message */
export enum IgnoredStateValueReason {
  /**
   * The current state of the runtime has the same or a newer observation,
   * for example a resend after a lost `ack`
   */
  Outdated = "outdated",
  /** The seat name or the class name ends in an entity id of the game (decision 40) */
  EntityId = "entity_id",
}

export interface IgnoredStateValue {
  readonly capabilityId: StateCapabilityId;
  readonly reason: IgnoredStateValueReason;
}

export type PublishStateValuesOutput =
  | {
      readonly result: AcknowledgementResult.Accepted;
      /** The new current states, for the delivery to the viewers */
      readonly states: CurrentState[];
      /** The capabilities whose value also went into the history */
      readonly historyCapabilityIds: StateCapabilityId[];
      /** The values that changed nothing */
      readonly ignoredValues: IgnoredStateValue[];
    }
  | {
      readonly result: AcknowledgementResult.Refused;
      readonly errorCode: StateValuesRefusal;
    };

/** Null when the catalog and the announcement accept all values */
const findContentProblem = (
  content: StateValuesContent,
  announcement: PublishStateValuesInput["announcement"],
): StateValuesRefusal | null => {
  const connector = CONNECTOR_CATALOG[content.connector_id];
  if (
    content.connector_version > connector.version ||
    content.values.some(
      (value) => !connector.capabilityIds.includes(value.capability_id),
    )
  )
    return AcknowledgementErrorCode.MessageNotValid;

  const isAnnounced = content.values.every(
    (value) =>
      announcement !== null &&
      isCapabilitySourceAnnounced(announcement, {
        connector_id: content.connector_id,
        connector_version: content.connector_version,
        capability_id: value.capability_id,
        capability_version: value.capability_version,
      }),
  );
  return isAnnounced ? null : AcknowledgementErrorCode.CapabilityNotAnnounced;
};

/**
 * The desktop companion sends each value within seconds of its observation.
 * A time in the future or older than the stale time thus comes from a wrong
 * clock of the machine. The time goes into the range from the stale time to
 * the arrival: a machine with a late clock still uploads its states, and the
 * history gets no old time. A time in the range does not move, thus a resend
 * of the same or an older value is still outdated. Only with a wrong clock, a
 * resend gets a newer moved time, and the relay accepts it again.
 */
const getObservedAt = (
  reportedObservedAt: Date,
  now: Date,
  staleAfterMilliseconds: number,
) =>
  new Date(
    Math.min(
      now.getTime(),
      Math.max(
        reportedObservedAt.getTime(),
        now.getTime() - staleAfterMilliseconds,
      ),
    ),
  );

/**
 * The desktop companion removes the entity ids (decision 40, see
 * `entityIdRule.ts` of the domain package). This check applies the rule also
 * to a runtime that does not.
 */
const hasEntityId = (stateValue: StateValue): boolean => {
  switch (stateValue.capability_id) {
    case CapabilityId.PlayerVitals:
      return hasTrailingEntityId(stateValue.value.seat_name ?? "");

    case CapabilityId.ShipStatus:
      return hasTrailingEntityId(stateValue.value.vehicle?.class_name ?? "");

    case CapabilityId.WalletBalance:
      return false;

    default:
      throw new Error(
        `Unknown state capability: ${JSON.stringify(stateValue satisfies never)}`,
      );
  }
};

const refuse = (errorCode: StateValuesRefusal): PublishStateValuesOutput => ({
  result: AcknowledgementResult.Refused,
  errorCode,
});

/**
 * Stores the values of one `state_values` message of a runtime of the actor
 * (the owner): the relay service calls it with the actor of the
 * `RuntimeConnection`. It checks the permission, the schema of the catalog,
 * the connector, the announcement and the Unleash flag. The relay service
 * applies the rate limit of each capability and the runtime kind before the
 * call.
 *
 * Each value replaces the current state of the owner, the capability, the
 * connector and the runtime. A value also goes into the history when
 * `historyIntervalMilliseconds` of the capability passed since the last
 * history row of the owner, the capability and the connector (of all
 * runtimes). The relay never changes or deletes a history row.
 *
 * A value changes nothing (`IgnoredStateValueReason`) when its seat name or
 * class name ends in an entity id, or when its observation is not newer than
 * the observation of the current state of the runtime (for example a resend
 * after a lost `ack`). Thus a resend does not change the time of the arrival
 * of an old value. The keep-alive of an unchanged value has a new
 * observation. The message is still accepted: one `ack` cannot refuse one
 * value of a message.
 *
 * The times of the current states come from `context.stateUploadMemory`.
 * Without the memory, and for the times that the memory does not have (for
 * example after a restart), the use case reads them from the database.
 *
 * The time of the arrival is `context.now()`, the time of the relay. It also
 * applies to the history interval and to the stale time. A time of the
 * observation after it becomes the time of the arrival, and a time older than
 * the stale time of the capability becomes the oldest time within the stale
 * time (see "Time" of `docs/remote-control-program/README.md`).
 *
 * The relay service parses the message with the schema of the protocol
 * before the call. The use case validates the content again, thus each
 * caller applies the rule of the catalog. The logs get no values.
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen
 * (the relay service closes with `access_denied`), or when the switch of the
 * full Remote Control Program is off
 * (`RemoteControlProgramErrorMessage.ProgramTurnedOff`, the relay service
 * closes with `program_turned_off`)
 * @returns the `ack` of the message: accepted with the new current states,
 * or refused with the error code
 */
export const publishStateValues = (
  context: ApplicationContext,
  actor: Actor,
  input: PublishStateValuesInput,
): Promise<PublishStateValuesOutput> =>
  withSpan(context, "publishStateValues", async (span) => {
    const citizen = requireRemoteControlProgramUse(actor);

    const parsedContent = stateValuesContentSchema.safeParse(input.content);
    if (!parsedContent.success)
      return refuse(AcknowledgementErrorCode.MessageNotValid);
    const content = parsedContent.data;
    span.setAttribute(
      "remote_control_program.capability_ids",
      content.values.map((value) => value.capability_id),
    );

    const contentProblem = findContentProblem(content, input.announcement);
    if (contentProblem) return refuse(contentProblem);

    if (await context.isRemoteControlProgramTurnedOff())
      throw new ForbiddenError(
        RemoteControlProgramErrorMessage.ProgramTurnedOff,
      );

    const now = context.now();
    const ignoredValues: IgnoredStateValue[] = [];
    const ignore = (
      capabilityId: StateCapabilityId,
      reason: IgnoredStateValueReason,
    ) => {
      ignoredValues.push({ capabilityId, reason });
    };

    const acceptableValues = content.values.flatMap((stateValue) => {
      const { capability_id: capabilityId } = stateValue;
      if (hasEntityId(stateValue)) {
        ignore(capabilityId, IgnoredStateValueReason.EntityId);
        return [];
      }

      const observedAt = getObservedAt(
        new Date(stateValue.observed_at),
        now,
        CAPABILITY_CATALOG[capabilityId].staleAfterMilliseconds,
      );
      return [{ stateValue, observedAt }];
    });

    const memory = context.stateUploadMemory ?? new StateUploadMemory();
    const toKey = (capabilityId: StateCapabilityId) => ({
      ownerId: citizen.id,
      connectorId: content.connector_id,
      capabilityId,
      runtimeId: input.runtime_id,
    });
    const timesByCapabilityId = await loadStateUploadTimes(context, memory, {
      ownerId: citizen.id,
      connectorId: content.connector_id,
      runtimeId: input.runtime_id,
      capabilityIds: acceptableValues.map(
        ({ stateValue }) => stateValue.capability_id,
      ),
    });

    const states: CurrentState[] = [];
    const historyCapabilityIds: StateCapabilityId[] = [];
    const memoryWrites: {
      readonly capabilityId: StateCapabilityId;
      readonly write: StateUploadWrite;
    }[] = [];
    const writes = acceptableValues.flatMap(({ stateValue, observedAt }) => {
      const { capability_id: capabilityId } = stateValue;
      const times = timesByCapabilityId.get(capabilityId);
      const ownObservedAt = times?.observedAt ?? null;
      if (
        ownObservedAt !== null &&
        ownObservedAt.getTime() >= observedAt.getTime()
      ) {
        ignore(capabilityId, IgnoredStateValueReason.Outdated);
        return [];
      }

      const lastHistoryRecordedAt = times?.historyRecordedAt ?? null;
      const isHistoryDue =
        lastHistoryRecordedAt === null ||
        now.getTime() - lastHistoryRecordedAt.getTime() >=
          CAPABILITY_CATALOG[capabilityId].historyIntervalMilliseconds;

      const rowContext = {
        connectorVersion: content.connector_version,
        capabilityVersion: stateValue.capability_version,
        value: stateValue.value,
        gameEnvironment: stateValue.game_environment,
        gameBuild: stateValue.game_build,
        observedAt,
        receivedAt: now,
      };
      const currentStateWrite =
        context.prisma.remoteControlProgramCurrentState.upsert({
          where: {
            ownerId_capabilityId_connectorId_runtimeId: {
              ownerId: citizen.id,
              capabilityId,
              connectorId: content.connector_id,
              runtimeId: input.runtime_id,
            },
          },
          create: {
            ownerId: citizen.id,
            capabilityId,
            connectorId: content.connector_id,
            runtimeId: input.runtime_id,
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
        owner_id: citizen.id,
        connector_id: content.connector_id,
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
          ownerId: citizen.id,
          runtimeId: input.runtime_id,
          connectorId: content.connector_id,
          connectorVersion: content.connector_version,
          gameEnvironment: stateValue.game_environment,
          gameBuild: stateValue.game_build,
          observedAt,
          receivedAt: now,
        }),
      ];
    });

    if (writes.length > 0) {
      // The current state and its history row commit together. Thus after a failed write, the resend of the runtime finds the same history interval.
      try {
        await context.prisma.$transaction(writes);
      } catch (error) {
        for (const { capabilityId } of memoryWrites)
          memory.forget(toKey(capabilityId));
        throw error;
      }
      for (const { capabilityId, write } of memoryWrites)
        memory.recordWrite(toKey(capabilityId), write);
    }
    span.setAttributes({
      "remote_control_program.history_row_count": historyCapabilityIds.length,
      "remote_control_program.ignored_value_reasons": ignoredValues.map(
        (ignoredValue) => ignoredValue.reason,
      ),
    });

    return {
      result: AcknowledgementResult.Accepted,
      states,
      historyCapabilityIds,
      ignoredValues,
    };
  });
