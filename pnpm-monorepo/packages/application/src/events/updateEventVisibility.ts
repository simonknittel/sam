import { EventVisibility } from "@sam-monorepo/database/browser";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  EVENT_MAX_VISIBILITY_ROLES,
  getAccessManagers,
  mapEventVisibilityToGrants,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { AccessTarget } from "../access/accessTarget.js";
import {
  changeAccessGrantsInTransaction,
  completeAccessGrantsChange,
  type AccessGrantsChange,
} from "../access/changeAccessGrants.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import {
  getVisibilityRoleIdsOfGrants,
  replaceEventViewGrants,
} from "./eventAccessFields.js";
import { loadEventAccessTarget } from "./eventAccessTarget.js";
import { resolveVisibilityRoleIds } from "./eventVisibilityRoles.js";

export const updateEventVisibilityInputSchema = z.object({
  event_id: idSchema,
  visibility: z.enum(EventVisibility),
  visibility_role_ids: z.array(idSchema).max(EVENT_MAX_VISIBILITY_ROLES),
});

export type UpdateEventVisibilityInput = z.infer<
  typeof updateEventVisibilityInputSchema
>;

/**
 * The visibility replaces the View grants of the event. The Manage grants
 * stay: the managers field changes them. A restricted event needs a role
 * that sees it: a visibility role, or a manager role, which also sees the
 * event but is not a visibility role (see `getVisibilityRoleIdsOfGrants()`).
 *
 * @param roleIds Undefined keeps the visibility roles of the event
 */
export const changeEventVisibilityInTransaction = (
  transaction: Prisma.TransactionClient,
  context: ApplicationContext,
  actor: Actor,
  target: AccessTarget,
  visibility: EventVisibility,
  roleIds: readonly string[] | undefined,
): Promise<AccessGrantsChange | null> =>
  changeAccessGrantsInTransaction(
    transaction,
    context,
    actor,
    target,
    async ({ grants }) => {
      const previousRoleIds = getVisibilityRoleIdsOfGrants(grants);
      const visibilityRoleIds = await resolveVisibilityRoleIds(
        context,
        actor,
        visibility,
        roleIds ?? previousRoleIds,
        previousRoleIds,
        getAccessManagers(grants).roleIds.length > 0,
      );

      return replaceEventViewGrants(
        grants,
        mapEventVisibilityToGrants(visibility, visibilityRoleIds),
      );
    },
  );

/** The visibility field of the settings of an event */
export const updateEventVisibility = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateEventVisibilityInput,
): Promise<void> =>
  withSpan(context, "updateEventVisibility", async () => {
    const target = await loadEventAccessTarget(context, actor, input.event_id);
    const change = await context.prisma.$transaction((transaction) =>
      changeEventVisibilityInTransaction(
        transaction,
        context,
        actor,
        target,
        input.visibility,
        input.visibility_role_ids,
      ),
    );

    await completeAccessGrantsChange(context, change);
  });
