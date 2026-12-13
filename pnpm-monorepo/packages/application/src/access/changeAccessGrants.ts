import type { Prisma } from "@sam-monorepo/database/client";
import {
  AuditEventType,
  isSameAccessGrants,
  toAuditAccessGrants,
  type AccessGrant,
  type AuditEventInput,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext, Notification } from "../context.js";
import { ForbiddenError, NotFoundError } from "../errors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import { withSpan } from "../withSpan.js";
import { requireValidAccessGrants } from "./accessGrantsValidation.js";
import { lockAccessItem } from "./accessItemLock.js";
import type {
  AccessTarget,
  AccessTargetItem,
  CurrentAccess,
} from "./accessTarget.js";
import { loadAccessTarget } from "./accessTargets.js";

/**
 * Gives all grants of the item after the change, from the current grants.
 * It runs after the check of `canChangeAccess`, thus its errors (for example
 * a conflict) do not tell more than a refusal.
 */
export type AccessGrantsChangeBuilder = (
  current: CurrentAccess,
) => readonly AccessGrant[] | Promise<readonly AccessGrant[]>;

export interface AccessGrantsChange {
  readonly previousGrants: readonly AccessGrant[];
  readonly grants: readonly AccessGrant[];
  /** Write it after the commit */
  readonly auditEvent: AuditEventInput;
  /** Trigger them after the commit */
  readonly notifications: Notification[];
}

/**
 * `changeAccessGrants()` on the transaction of a caller that writes more
 * fields of the item (for example `updateEvent()`). The caller writes the
 * system log and triggers the notifications after the commit (see
 * `completeAccessGrantsChange()`).
 *
 * @returns Null when the grants stay the same
 */
export const changeAccessGrantsInTransaction = async (
  transaction: Prisma.TransactionClient,
  context: ApplicationContext,
  actor: Actor,
  target: AccessTarget,
  buildGrants: AccessGrantsChangeBuilder,
): Promise<AccessGrantsChange | null> => {
  if (!target.canChangeAccess)
    throw new ForbiddenError("The user cannot change the access of the item");

  const current = await lockAccessItem(transaction, target.item);
  if (!current) throw new NotFoundError(target.notFoundMessage);

  const grants = await buildGrants(current);
  await requireValidAccessGrants(
    context,
    actor,
    target.configuration,
    grants,
    current.grants,
  );
  await target.validateGrants(grants);
  if (isSameAccessGrants(current.grants, grants)) return null;

  const notifications = await target.writeGrants(
    transaction,
    current.grants,
    grants,
  );

  return {
    previousGrants: current.grants,
    grants,
    auditEvent: {
      type: AuditEventType.ACCESS_GRANTS_REPLACED,
      data: {
        itemKind: target.item.kind,
        itemId: target.item.id,
        previousGrants: toAuditAccessGrants(current.grants),
        grants: toAuditAccessGrants(grants),
        ...target.auditScope,
      },
      createdById: actor.userId,
    },
    notifications,
  };
};

/** The system log and the notifications of a change, after the commit */
export const completeAccessGrantsChange = async (
  context: ApplicationContext,
  change: AccessGrantsChange | null,
): Promise<void> => {
  if (!change) return;

  await context.audit.create([change.auditEvent]);
  await triggerNotificationsAfterSave(context, change.notifications);
};

/**
 * Changes a part of the grants of an event template, an event or a task, for
 * example the managers of an event: `buildGrants` gets the current grants
 * and gives all grants of the item after the change. The write locks the
 * item and reads its grants again, thus a parallel change of the other
 * grants (for example the visibility of the event) stays. The actor needs
 * `canChangeAccess` (Manage, plus the share permission where the kind has
 * one, or the override permission).
 */
export const changeAccessGrants = (
  context: ApplicationContext,
  actor: Actor,
  item: AccessTargetItem,
  buildGrants: AccessGrantsChangeBuilder,
): Promise<void> =>
  withSpan(context, "changeAccessGrants", async () => {
    const target = await loadAccessTarget(context, actor, item);
    const change = await context.prisma.$transaction((transaction) =>
      changeAccessGrantsInTransaction(
        transaction,
        context,
        actor,
        target,
        buildGrants,
      ),
    );

    await completeAccessGrantsChange(context, change);
  });
