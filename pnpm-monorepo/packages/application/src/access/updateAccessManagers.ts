import {
  AccessItemKind,
  AccessLevel,
  addAccessManagers,
  EVENT_ACCESS,
  getAccessManagers,
  removeAccessManagers,
  TASK_ACCESS,
  type AccessManagers,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError, ValidationError } from "../errors.js";
import { isPublicEventGrants } from "../events/eventAccessFields.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { AccessErrorMessage } from "./accessErrors.js";
import type { CurrentAccess } from "./accessTarget.js";
import { changeAccessGrants } from "./changeAccessGrants.js";

export enum AccessManagersAction {
  Add = "add",
  Remove = "remove",
}

export const updateAccessManagersInputSchema = z.object({
  item_kind: z.enum([AccessItemKind.Event, AccessItemKind.Task]),
  item_id: idSchema,
  action: z.enum(AccessManagersAction),
  citizen_ids: z
    .array(idSchema)
    .max(
      Math.max(
        EVENT_ACCESS.maximumCitizenGrants,
        TASK_ACCESS.maximumCitizenGrants,
      ),
    )
    .default([]),
  role_ids: z
    .array(idSchema)
    .max(
      Math.max(EVENT_ACCESS.maximumRoleGrants, TASK_ACCESS.maximumRoleGrants),
    )
    .default([]),
});

export type UpdateAccessManagersInput = z.output<
  typeof updateAccessManagersInputSchema
>;

/**
 * A role that stops managing a restricted event keeps seeing it: the
 * visibility field then lists it again. On a public event everybody sees it
 * anyway. A task has only Manage grants.
 */
const getRemainingRoleLevel = (
  kind: UpdateAccessManagersInput["item_kind"],
  grants: CurrentAccess["grants"],
) =>
  kind === AccessItemKind.Event && !isPublicEventGrants(grants)
    ? AccessLevel.View
    : null;

/**
 * Each citizen and role must be a manager: else a repeated removal looks like
 * a change. The owner stays: the transfer of the owner changes it.
 */
const removeManagers = (
  kind: UpdateAccessManagersInput["item_kind"],
  { grants, ownerId }: CurrentAccess,
  managers: AccessManagers,
) => {
  if (ownerId !== null && managers.citizenIds.includes(ownerId))
    throw new ConflictError(AccessErrorMessage.OwnerNotRemovable);

  const current = getAccessManagers(grants);
  if (
    managers.citizenIds.some(
      (citizenId) => !current.citizenIds.includes(citizenId),
    ) ||
    managers.roleIds.some((roleId) => !current.roleIds.includes(roleId))
  )
    throw new ConflictError(AccessErrorMessage.NotManager);

  return removeAccessManagers(
    grants,
    managers,
    getRemainingRoleLevel(kind, grants),
  );
};

/**
 * Adds or removes the citizens and the roles of the Manage grants of an
 * event or a task. Adding skips the owner. The access target of an event
 * writes the activity entries and notifies the new citizen managers.
 */
export const updateAccessManagers = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateAccessManagersInput,
): Promise<void> =>
  withSpan(context, "updateAccessManagers", async () => {
    const managers: AccessManagers = {
      citizenIds: [...new Set(input.citizen_ids)],
      roleIds: [...new Set(input.role_ids)],
    };
    if (managers.citizenIds.length + managers.roleIds.length <= 0)
      throw new ValidationError(AccessErrorMessage.NoManagerSelected);

    await changeAccessGrants(
      context,
      actor,
      { kind: input.item_kind, id: input.item_id },
      (current) => {
        switch (input.action) {
          case AccessManagersAction.Add:
            return addAccessManagers(current, managers);

          case AccessManagersAction.Remove:
            return removeManagers(input.item_kind, current, managers);

          default:
            throw new Error(
              `Unknown managers action: ${input.action satisfies never}`,
            );
        }
      },
    );
  });
