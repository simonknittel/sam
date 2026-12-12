import { EventActivityType } from "@sam-monorepo/database/browser";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  AuditEventType,
  EVENT_MAX_CITIZENS_PER_REQUEST,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError, NotFoundError, ValidationError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import {
  getManagerCitizenIdsOfGrants,
  loadLockedEventAccess,
} from "./eventAccessFields.js";
import { createEventActivity } from "./eventActivity.js";
import { EventErrorMessage } from "./eventErrors.js";
import {
  EVENT_MANAGE_GUARD_SELECT,
  requireManageableEvent,
} from "./eventManageGuard.js";
import { isEventManager } from "./eventMembership.js";
import { loadEventOutput, type GetEventOutput } from "./getEvent.js";

export const removeEventManagersInputSchema = z.object({
  event_id: idSchema,
  citizen_ids: z
    .array(idSchema)
    .max(EVENT_MAX_CITIZENS_PER_REQUEST)
    .describe(
      "Managers of the event. The owner is not removable: transfer the ownership instead.",
    ),
});

export type RemoveEventManagersInput = z.infer<
  typeof removeEventManagersInputSchema
>;

/**
 * It removes the Manage grants of the citizens. The owner stays: the transfer
 * of the owner changes it.
 */
export const removeEventManagers = (
  context: ApplicationContext,
  actor: Actor,
  input: RemoveEventManagersInput,
): Promise<GetEventOutput> =>
  withSpan(context, "removeEventManagers", async () => {
    const event = await context.prisma.event.findUnique({
      where: {
        id: input.event_id,
        deletedAt: null,
      },
      select: EVENT_MANAGE_GUARD_SELECT,
    });
    if (!event) throw new NotFoundError(EventErrorMessage.NotFound);
    requireManageableEvent(context, actor, event, isEventManager);

    const actingManagerId = actor.citizen?.id ?? null;

    const managerIdsToRemove = Array.from(new Set(input.citizen_ids));
    if (managerIdsToRemove.length <= 0)
      throw new ValidationError(EventErrorMessage.NoCitizenSelected);
    const removedIds = new Set(managerIdsToRemove);

    /**
     * One transaction, so the activity entries cannot get lost while the
     * removal goes through. The lock keeps a parallel change of the grants
     * from getting lost.
     */
    await context.prisma.$transaction(async (transaction) => {
      const { ownerId, grants } = await loadLockedEventAccess(
        transaction,
        event.id,
      );
      if (ownerId !== null && removedIds.has(ownerId))
        throw new ConflictError(EventErrorMessage.OwnerNotRemovable);

      /**
       * Without this check a repeated removal would get an activity entry
       * for a change that never happened. A different tab or manager
       * removed the citizen before.
       */
      const existingManagerIds = new Set(getManagerCitizenIdsOfGrants(grants));
      if (
        managerIdsToRemove.some(
          (managerId) => !existingManagerIds.has(managerId),
        )
      )
        throw new ConflictError(EventErrorMessage.CitizenNotManager);

      await replaceAccessGrantsInTransaction(
        transaction,
        { kind: AccessItemKind.Event, id: event.id },
        grants.filter(
          ({ grantee, level }) =>
            !(
              grantee.kind === AccessGranteeKind.Citizen &&
              level === AccessLevel.Manage &&
              removedIds.has(grantee.citizenId)
            ),
        ),
        actingManagerId,
      );

      for (const managerId of managerIdsToRemove)
        await createEventActivity(transaction, {
          eventId: event.id,
          citizenId: actingManagerId,
          type: EventActivityType.MANAGER_REMOVED,
          payload: { citizenId: managerId },
        });
    });

    await context.audit.create(
      managerIdsToRemove.map((managerId) => ({
        type: AuditEventType.EVENT_MANAGER_REMOVED,
        data: {
          eventId: event.id,
          managerId,
        },
        createdById: actor.userId,
      })),
    );

    return loadEventOutput(context, actor, event.id);
  });
