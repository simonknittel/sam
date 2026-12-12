import { EventActivityType } from "@sam-monorepo/database/browser";
import { isPrismaError, PrismaErrorCode } from "@sam-monorepo/database/client";
import {
  AccessItemKind,
  AuditEventType,
  EVENT_MAX_CITIZENS_PER_REQUEST,
  mapEventManagersToGrants,
  mergeAccessGrants,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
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

export const addEventManagersInputSchema = z.object({
  event_id: idSchema,
  citizen_ids: z
    .array(idSchema)
    .max(EVENT_MAX_CITIZENS_PER_REQUEST)
    .describe(
      "The citizens who become managers. Managers can change the event, its participants, its managers and its lineup. Citizens who already manage the event (also the owner) are skipped. Each new manager gets a notification.",
    ),
});

export type AddEventManagersInput = z.infer<typeof addEventManagersInputSchema>;

export const addEventManagers = (
  context: ApplicationContext,
  actor: Actor,
  input: AddEventManagersInput,
): Promise<GetEventOutput> =>
  withSpan(context, "addEventManagers", async () => {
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
    const requestedManagerIds = Array.from(new Set(input.citizen_ids));

    /**
     * One transaction, so the activity entries cannot get lost while the
     * assignment goes through. The lock keeps a parallel change of the
     * grants from getting lost.
     */
    let managerIdsToAdd: string[];
    try {
      managerIdsToAdd = await context.prisma.$transaction(
        async (transaction) => {
          const { ownerId, grants } = await loadLockedEventAccess(
            transaction,
            event.id,
          );

          /**
           * Else a citizen who already manages the event would get an
           * activity entry for a change that never happened
           */
          const existingManagerIds = new Set([
            ...(ownerId === null ? [] : [ownerId]),
            ...getManagerCitizenIdsOfGrants(grants),
          ]);
          const newManagerIds = requestedManagerIds.filter(
            (managerId) => !existingManagerIds.has(managerId),
          );
          if (newManagerIds.length <= 0) return newManagerIds;

          await replaceAccessGrantsInTransaction(
            transaction,
            { kind: AccessItemKind.Event, id: event.id },
            mergeAccessGrants([
              ...grants,
              ...mapEventManagersToGrants(newManagerIds),
            ]),
            actingManagerId,
          );

          for (const managerId of newManagerIds)
            await createEventActivity(transaction, {
              eventId: event.id,
              citizenId: actingManagerId,
              type: EventActivityType.MANAGER_ADDED,
              payload: { citizenId: managerId },
            });

          return newManagerIds;
        },
      );
    } catch (error) {
      // A grant of a citizen that does not exist
      if (isPrismaError(error, PrismaErrorCode.ForeignKeyConstraintFailed))
        throw new ValidationError(EventErrorMessage.UnknownCitizen);
      throw error;
    }

    await context.audit.create([
      {
        type: AuditEventType.EVENT_MANAGERS_ASSIGNED,
        data: {
          eventId: event.id,
          managerIds: input.citizen_ids,
        },
        createdById: actor.userId,
      },
    ]);

    await triggerNotificationsAfterSave(
      context,
      managerIdsToAdd
        .filter((managerId) => managerId !== actingManagerId)
        .map((managerId) => ({
          type: "EventManagerAdded",
          payload: { eventId: event.id, citizenId: managerId },
        })),
    );

    return loadEventOutput(context, actor, event.id);
  });
