import { AccessItemKind, EVENT_TEMPLATE_ACCESS } from "@sam-monorepo/domain";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { AccessTarget } from "../access/accessTarget.js";
import { writeLegacyOwner } from "../access/legacyAccessStorage.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  ConflictError,
  NotFoundError,
  rethrowRecordNotFound,
} from "../errors.js";
import { findEventTemplateAccess } from "./eventTemplateAccess.js";
import { EventTemplateErrorMessage } from "./eventTemplateErrors.js";

/**
 * A deleted template keeps its owner and its grants: the owner and the
 * `event;manage` holders see it for the restore, but nobody changes it.
 *
 * @throws NotFoundError when the actor cannot see the template
 */
export const loadEventTemplateAccessTarget = async (
  context: ApplicationContext,
  actor: Actor,
  templateId: string,
): Promise<AccessTarget> => {
  const access = await findEventTemplateAccess(context, actor, templateId);
  if (!access) throw new NotFoundError(EventTemplateErrorMessage.NotFound);

  const { template, permissions, grants } = access;
  const item = { kind: AccessItemKind.EventTemplate, id: template.id };
  const updatedById = actor.citizen?.id ?? null;

  const requireNotDeleted = () => {
    if (template.deletedAt !== null)
      throw new ConflictError(EventTemplateErrorMessage.Deleted);

    return Promise.resolve();
  };

  return {
    configuration: EVENT_TEMPLATE_ACCESS,
    grants,
    hasOwner: true,
    ownerId: template.ownerId,
    canChangeAccess: permissions.canChangeAccess,
    canTransferOwner: permissions.canTransferOwner,
    auditScope: {},
    positionIds: new Set(),
    validateGrants: requireNotDeleted,
    validateOwner: requireNotDeleted,
    /**
     * The condition on `deletedAt` (see `updateEventTemplate()`) rolls back
     * the whole transaction
     */
    writeGrants: (newGrants) =>
      rethrowRecordNotFound(
        () =>
          context.prisma.$transaction(async (transaction) => {
            await transaction.eventTemplate.update({
              where: { id: template.id, deletedAt: null },
              data: { updatedById },
              select: { id: true },
            });
            await replaceAccessGrantsInTransaction(
              transaction,
              item,
              newGrants,
              updatedById,
            );
          }),
        EventTemplateErrorMessage.NotFound,
      ),
    writeOwner: (ownerId) =>
      rethrowRecordNotFound(
        () =>
          context.prisma.$transaction(async (transaction) => {
            await transaction.eventTemplate.update({
              where: { id: template.id, deletedAt: null },
              data: { ownerId, updatedById },
              select: { id: true },
            });
            await writeLegacyOwner(transaction, item, ownerId);
          }),
        EventTemplateErrorMessage.NotFound,
      ),
  };
};
