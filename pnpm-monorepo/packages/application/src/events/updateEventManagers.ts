import {
  AccessItemKind,
  addAccessManagers,
  EVENT_ACCESS,
  getAccessManagers,
  removeAccessManagers,
  type AccessManagers,
} from "@sam-monorepo/domain";
import * as z from "zod";
import {
  changeAccessGrants,
  type CurrentAccess,
} from "../access/replaceAccessGrants.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError, ValidationError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { EventErrorMessage } from "./eventErrors.js";
import { loadEventOutput, type GetEventOutput } from "./getEvent.js";

export enum EventManagersAction {
  Add = "add",
  Remove = "remove",
}

export const updateEventManagersInputSchema = z.object({
  event_id: idSchema,
  action: z.enum(EventManagersAction),
  citizen_ids: z
    .array(idSchema)
    .max(EVENT_ACCESS.maximumCitizenGrants)
    .default([]),
  role_ids: z.array(idSchema).max(EVENT_ACCESS.maximumRoleGrants).default([]),
});

export type UpdateEventManagersInput = z.output<
  typeof updateEventManagersInputSchema
>;

/** The owner manages the event already: a grant would add nothing */
const addManagers = (
  { grants, ownerId }: CurrentAccess,
  { citizenIds, roleIds }: AccessManagers,
) =>
  addAccessManagers(grants, {
    roleIds,
    citizenIds: citizenIds.filter((citizenId) => citizenId !== ownerId),
  });

/**
 * Each citizen and role must be a manager: else a repeated removal looks like
 * a change. The owner stays: the transfer of the owner changes it.
 */
const removeManagers = (
  { grants, ownerId }: CurrentAccess,
  managers: AccessManagers,
) => {
  if (ownerId !== null && managers.citizenIds.includes(ownerId))
    throw new ConflictError(EventErrorMessage.OwnerNotRemovable);

  const current = getAccessManagers(grants);
  if (
    managers.citizenIds.some(
      (citizenId) => !current.citizenIds.includes(citizenId),
    ) ||
    managers.roleIds.some((roleId) => !current.roleIds.includes(roleId))
  )
    throw new ConflictError(EventErrorMessage.NotManager);

  return removeAccessManagers(grants, managers);
};

/**
 * Adds or removes the citizens and the roles of the Manage grants of an
 * event. The access target of the event writes the activity entries and
 * notifies the new citizen managers.
 */
export const updateEventManagers = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateEventManagersInput,
): Promise<GetEventOutput> =>
  withSpan(context, "updateEventManagers", async () => {
    const managers: AccessManagers = {
      citizenIds: [...new Set(input.citizen_ids)],
      roleIds: [...new Set(input.role_ids)],
    };
    if (managers.citizenIds.length + managers.roleIds.length <= 0)
      throw new ValidationError(EventErrorMessage.NoManagerSelected);

    await changeAccessGrants(
      context,
      actor,
      { kind: AccessItemKind.Event, id: input.event_id },
      (current) => {
        switch (input.action) {
          case EventManagersAction.Add:
            return addManagers(current, managers);

          case EventManagersAction.Remove:
            return removeManagers(current, managers);

          default:
            throw new Error(
              `Unknown event managers action: ${input.action satisfies never}`,
            );
        }
      },
    );

    return loadEventOutput(context, actor, input.event_id);
  });
