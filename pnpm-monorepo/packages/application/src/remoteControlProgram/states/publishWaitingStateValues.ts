import { ConnectorId, runtimeIdSchema } from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { ForbiddenError } from "../../errors.js";
import { withSpan } from "../../withSpan.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import {
  publishStateValues,
  type PublishedStateValues,
} from "./publishStateValues.js";

export const publishWaitingStateValuesInputSchema = z.object({
  /** The runtime of the connection (`RuntimeConnection.runtimeId`) */
  runtime_id: runtimeIdSchema,
});

export type PublishWaitingStateValuesInput = z.output<
  typeof publishWaitingStateValuesInputSchema
>;

const NO_WAITING_VALUES: PublishedStateValues = {
  states: [],
  historyCapabilityIds: [],
  ignoredValues: [],
  nextWaitingValueDueAt: null,
};

/**
 * Stores the waiting values of a runtime of the actor (the owner) whose
 * minimum interval ended (see `IgnoredStateValueReason.Waiting`). The relay
 * service calls it at `nextWaitingValueDueAt` of the last upload of the
 * runtime. The desktop companion sends no frames while the frames do not
 * change, thus without this call, the last change before a pause would not
 * go into the current state.
 *
 * The waiting values are only in `context.stateUploadMemory`: without the
 * memory, the use case does nothing. Only the gRPC connector supplies
 * states.
 *
 * @throws ForbiddenError like `publishGrpcFrames()`
 */
export const publishWaitingStateValues = (
  context: ApplicationContext,
  actor: Actor,
  input: PublishWaitingStateValuesInput,
): Promise<PublishedStateValues> =>
  withSpan(context, "publishWaitingStateValues", async (span) => {
    const citizen = requireRemoteControlProgramUse(actor);

    if (await context.isRemoteControlProgramTurnedOff())
      throw new ForbiddenError(
        RemoteControlProgramErrorMessage.ProgramTurnedOff,
      );

    const memory = context.stateUploadMemory;
    const waitingValues =
      memory?.getWaitingValues(citizen.id, input.runtime_id) ?? [];
    span.setAttribute(
      "remote_control_program.waiting_value_count",
      waitingValues.length,
    );
    if (memory === null || waitingValues.length === 0) return NO_WAITING_VALUES;

    return publishStateValues(context, {
      ownerId: citizen.id,
      runtimeId: input.runtime_id,
      connectorId: ConnectorId.Grpc,
      values: waitingValues.map((waiting) => waiting.value),
      memory,
    });
  });
