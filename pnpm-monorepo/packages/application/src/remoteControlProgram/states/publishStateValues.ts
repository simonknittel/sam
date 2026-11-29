import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  announceContentSchema,
  CAPABILITY_CATALOG,
  CONNECTOR_CATALOG,
  isCapabilitySourceAnnounced,
  runtimeIdSchema,
  stateValuesContentSchema,
  type CurrentState,
  type StateCapabilityId,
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

export type PublishStateValuesOutput =
  | {
      readonly result: AcknowledgementResult.Accepted;
      /** The new current states, for the delivery to the viewers */
      readonly states: CurrentState[];
      /** The capabilities whose value also went into the history */
      readonly historyCapabilityIds: StateCapabilityId[];
      /**
       * The capabilities whose value the relay ignored, because the current
       * state of the runtime has a newer observation
       */
      readonly outdatedCapabilityIds: StateCapabilityId[];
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
 * connector and the runtime. A value with an older observation than the
 * current state of the runtime changes nothing, for example a late resend.
 * A value also goes into the history when `historyIntervalMilliseconds` of
 * the capability passed since the last history row of the owner, the
 * capability and the connector (of all runtimes). The relay never changes or
 * deletes a history row.
 *
 * The time of the arrival is `context.now()`, the time of the relay. It also
 * applies to the history interval. A time of the observation after it
 * becomes the time of the arrival (see "Time" of
 * `docs/remote-control-program/README.md`).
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
    const previousRows =
      await context.prisma.remoteControlProgramCurrentState.findMany({
        where: {
          ownerId: citizen.id,
          connectorId: content.connector_id,
          capabilityId: {
            in: content.values.map((value) => value.capability_id),
          },
        },
        select: {
          runtimeId: true,
          capabilityId: true,
          observedAt: true,
          historyRecordedAt: true,
        },
      });

    const states: CurrentState[] = [];
    const historyCapabilityIds: StateCapabilityId[] = [];
    const outdatedCapabilityIds: StateCapabilityId[] = [];
    const writes = content.values.flatMap((stateValue) => {
      const { capability_id: capabilityId } = stateValue;
      const capabilityRows = previousRows.filter(
        (row) => row.capabilityId === capabilityId,
      );
      const ownRow = capabilityRows.find(
        (row) => row.runtimeId === input.runtime_id,
      );
      const reportedObservedAt = new Date(stateValue.observed_at);
      const observedAt = reportedObservedAt > now ? now : reportedObservedAt;
      if (ownRow && ownRow.observedAt > observedAt) {
        outdatedCapabilityIds.push(capabilityId);
        return [];
      }

      const historyTimes = capabilityRows.flatMap((row) =>
        row.historyRecordedAt ? [row.historyRecordedAt.getTime()] : [],
      );
      const isHistoryDue =
        historyTimes.length === 0 ||
        now.getTime() - Math.max(...historyTimes) >=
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

    // The current state and its history row commit together. Thus after a failed write, the resend of the runtime finds the same history interval.
    if (writes.length > 0) await context.prisma.$transaction(writes);
    span.setAttributes({
      "remote_control_program.history_row_count": historyCapabilityIds.length,
      "remote_control_program.outdated_value_count":
        outdatedCapabilityIds.length,
    });

    return {
      result: AcknowledgementResult.Accepted,
      states,
      historyCapabilityIds,
      outdatedCapabilityIds,
    };
  });
