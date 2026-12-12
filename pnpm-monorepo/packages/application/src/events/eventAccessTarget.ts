import {
  AccessItemKind,
  EVENT_ACCESS,
  resolveAccess,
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
import { EventErrorMessage } from "./eventErrors.js";
import { EVENT_MANAGE_GUARD_SELECT } from "./eventManageGuard.js";
import { isEventUpdatable } from "./eventManageRules.js";
import { isEventViewer, toEventMembershipSource } from "./eventMembership.js";

/**
 * The managers change the grants; the owner and the `event;manage` holders
 * transfer the owner. After the event, nobody changes its access, like the
 * other fields of the event.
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

  const permissions = resolveAccess({
    configuration: EVENT_ACCESS,
    item: toEventMembershipSource(event),
    viewer: toAccessViewer(actor, EVENT_ACCESS),
  });
  const item = { kind: AccessItemKind.Event, id: event.id };
  const updatedById = actor.citizen?.id ?? null;

  const requireUpdatable = () => {
    if (!isEventUpdatable(event, context.now()))
      throw new ConflictError(EventErrorMessage.EventEnded);

    return Promise.resolve();
  };

  return {
    configuration: EVENT_ACCESS,
    grants: toAccessGrants(event.accessGrants),
    hasOwner: true,
    ownerId: event.ownerId,
    canChangeAccess: permissions.canChangeAccess,
    canTransferOwner: permissions.canTransferOwner,
    auditScope: { eventId: event.id },
    positionIds: new Set(),
    validateGrants: requireUpdatable,
    validateOwner: requireUpdatable,
    writeGrants: (grants) =>
      rethrowRecordNotFound(
        () =>
          context.prisma.$transaction((transaction) =>
            replaceAccessGrantsInTransaction(
              transaction,
              item,
              grants,
              updatedById,
            ),
          ),
        EventErrorMessage.NotFound,
      ),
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
