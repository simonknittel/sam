import {
  AuditEventType,
  isSameAccessGrants,
  toAuditAccessGrants,
  type AccessGrant,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError } from "../errors.js";
import { withSpan } from "../withSpan.js";
import { requireValidAccessGrants } from "./accessGrantsValidation.js";
import type { AccessTargetItem } from "./accessTarget.js";
import { loadAccessTarget } from "./accessTargets.js";

export interface CurrentAccess {
  readonly grants: readonly AccessGrant[];
  /** Null: no owner */
  readonly ownerId: string | null;
}

/**
 * Changes a part of the grants of an event template, an event or a task, for
 * example the managers of an event: `change` gets the current grants and
 * gives all grants of the item after the change. Thus a parallel change of
 * the other grants (for example the visibility of the event) stays. The
 * actor needs `canChangeAccess` (Manage, plus the share permission where the
 * kind has one, or the override permission). `change` runs after this check,
 * thus its errors (for example a conflict) do not tell more than a refusal.
 */
export const changeAccessGrants = (
  context: ApplicationContext,
  actor: Actor,
  item: AccessTargetItem,
  change: (current: CurrentAccess) => readonly AccessGrant[],
): Promise<void> =>
  withSpan(context, "changeAccessGrants", async () => {
    const target = await loadAccessTarget(context, actor, item);
    if (!target.canChangeAccess)
      throw new ForbiddenError("The user cannot change the access of the item");

    const grants = change({ grants: target.grants, ownerId: target.ownerId });
    await requireValidAccessGrants(
      context,
      actor,
      target.configuration,
      grants,
      target.grants,
    );
    await target.validateGrants(grants);
    if (isSameAccessGrants(target.grants, grants)) return;

    await target.writeGrants(grants);

    await context.audit.create([
      {
        type: AuditEventType.ACCESS_GRANTS_REPLACED,
        data: {
          itemKind: item.kind,
          itemId: item.id,
          previousGrants: toAuditAccessGrants(target.grants),
          grants: toAuditAccessGrants(grants),
          ...target.auditScope,
        },
        createdById: actor.userId,
      },
    ]);
  });
