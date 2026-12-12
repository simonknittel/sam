import { EventActivityType } from "@sam-monorepo/database/browser";
import {
  AccessItemKind,
  EVENT_ACCESS,
  getAccessManagers,
  resolveAccess,
  type AccessCapabilities,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { toAccessGrants } from "../access/accessGrantRows.js";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { AccessTarget } from "../access/accessTarget.js";
import { toAccessViewer } from "../access/accessViewer.js";
import { writeLegacyOwner } from "../access/legacyAccessStorage.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  ConflictError,
  NotFoundError,
  rethrowRecordNotFound,
} from "../errors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import { createEventActivity } from "./eventActivity.js";
import { EventErrorMessage } from "./eventErrors.js";
import { EVENT_MANAGE_GUARD_SELECT } from "./eventManageGuard.js";
import { isEventUpdatable } from "./eventManageRules.js";
import {
  isEventViewer,
  toEventMembershipSource,
  type EventMembershipRow,
} from "./eventMembership.js";

/**
 * What the actor may do with the access of the event: the managers change the
 * grants, the owner and the `event;manage` holders transfer the owner
 */
export const resolveEventAccess = (
  actor: Actor,
  event: EventMembershipRow,
): AccessCapabilities =>
  resolveAccess({
    configuration: EVENT_ACCESS,
    item: toEventMembershipSource(event),
    viewer: toAccessViewer(actor, EVENT_ACCESS),
  });

/** The citizens of the Manage grants that a change adds and removes */
const diffManagerCitizenIds = (
  previousGrants: readonly AccessGrant[],
  grants: readonly AccessGrant[],
) => {
  const previousIds = new Set(getAccessManagers(previousGrants).citizenIds);
  const ids = new Set(getAccessManagers(grants).citizenIds);

  return {
    addedIds: [...ids].filter((id) => !previousIds.has(id)),
    removedIds: [...previousIds].filter((id) => !ids.has(id)),
  };
};

/**
 * After the event, nobody changes its access, like the other fields of the
 * event.
 *
 * @throws NotFoundError when the event does not exist or the actor cannot
 * see it
 */
export const loadEventAccessTarget = async (
  context: ApplicationContext,
  actor: Actor,
  eventId: string,
): Promise<AccessTarget> => {
  const event = await context.prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: EVENT_MANAGE_GUARD_SELECT,
  });
  // `isEventViewer()` leaves `event;read` to its callers
  if (
    !event ||
    !actor.authorize("event", "read") ||
    !isEventViewer(actor, event)
  )
    throw new NotFoundError(EventErrorMessage.NotFound);

  const permissions = resolveEventAccess(actor, event);
  const previousGrants = toAccessGrants(event.accessGrants);
  const item = { kind: AccessItemKind.Event, id: event.id };
  const updatedById = actor.citizen?.id ?? null;

  const requireUpdatable = () => {
    if (!isEventUpdatable(event, context.now()))
      throw new ConflictError(EventErrorMessage.EventEnded);

    return Promise.resolve();
  };

  return {
    configuration: EVENT_ACCESS,
    grants: previousGrants,
    hasOwner: true,
    ownerId: event.ownerId,
    canChangeAccess: permissions.canChangeAccess,
    canTransferOwner: permissions.canTransferOwner,
    auditScope: { eventId: event.id },
    positionIds: new Set(),
    validateGrants: requireUpdatable,
    validateOwner: requireUpdatable,
    /**
     * The activity of the event shows the citizens that become or stop being
     * managers, and each new manager gets a notification. The roles of the
     * Manage grants are only in the system log.
     */
    writeGrants: async (grants) => {
      const { addedIds, removedIds } = diffManagerCitizenIds(
        previousGrants,
        grants,
      );

      await rethrowRecordNotFound(
        () =>
          context.prisma.$transaction(async (transaction) => {
            await replaceAccessGrantsInTransaction(
              transaction,
              item,
              grants,
              updatedById,
            );

            for (const citizenId of addedIds)
              await createEventActivity(transaction, {
                eventId: event.id,
                citizenId: updatedById,
                type: EventActivityType.MANAGER_ADDED,
                payload: { citizenId },
              });
            for (const citizenId of removedIds)
              await createEventActivity(transaction, {
                eventId: event.id,
                citizenId: updatedById,
                type: EventActivityType.MANAGER_REMOVED,
                payload: { citizenId },
              });
          }),
        EventErrorMessage.NotFound,
      );

      await triggerNotificationsAfterSave(
        context,
        addedIds
          .filter((citizenId) => citizenId !== updatedById)
          .map((citizenId) => ({
            type: "EventManagerAdded",
            payload: { eventId: event.id, citizenId },
          })),
      );
    },
    /** The condition on `deletedAt` rolls back the whole transaction */
    writeOwner: (ownerId) =>
      rethrowRecordNotFound(
        () =>
          context.prisma.$transaction(async (transaction) => {
            await transaction.event.update({
              where: { id: event.id, deletedAt: null },
              data: { ownerId },
              select: { id: true },
            });
            await writeLegacyOwner(transaction, item, ownerId);
          }),
        EventErrorMessage.NotFound,
      ),
  };
};
