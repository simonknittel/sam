import {
  ACTIVE_CITIZEN_WHERE,
  AccessGranteeKind,
  AuditEventType,
  findAccessGrantsProblem,
  isSameAccessGrants,
  toAuditAccessGrants,
  type AccessGrant,
  type AccessItemKind,
} from "@sam-monorepo/domain";
import type * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, ValidationError } from "../errors.js";
import { requireVisibleRoles } from "../roles/roleVisibility.js";
import { withSpan } from "../withSpan.js";
import {
  AccessErrorMessage,
  getAccessGrantsProblemMessage,
} from "./accessErrors.js";
import {
  accessItemGrantsInputSchema,
  toAccessGrantOfInput,
  toAccessGrantOutput,
  type AccessGrantOutput,
} from "./accessGrantInput.js";
import type { AccessGrantItem } from "./accessGrantRows.js";
import type { AccessTarget } from "./accessTarget.js";
import { loadAccessTarget } from "./accessTargets.js";

export const replaceAccessGrantsInputSchema = accessItemGrantsInputSchema;

export type ReplaceAccessGrantsInput = z.infer<
  typeof replaceAccessGrantsInputSchema
>;

export interface ReplaceAccessGrantsOutput {
  readonly item_kind: AccessItemKind;
  readonly item_id: string;
  readonly grants: AccessGrantOutput[];
}

/**
 * A role that the item does not have yet must be visible for the actor, like
 * in the role pickers. A citizen must exist and not be deleted. A position
 * must be a position of the lineup of the item.
 */
export const requireValidGrantees = async (
  context: ApplicationContext,
  actor: Actor,
  target: AccessTarget,
  grants: readonly AccessGrant[],
) => {
  const previousRoleIds = new Set(
    target.grants.flatMap(({ grantee }) =>
      grantee.kind === AccessGranteeKind.Role ? [grantee.roleId] : [],
    ),
  );
  const newRoleIds = grants.flatMap(({ grantee }) =>
    grantee.kind === AccessGranteeKind.Role &&
    !previousRoleIds.has(grantee.roleId)
      ? [grantee.roleId]
      : [],
  );
  await requireVisibleRoles(
    context,
    actor,
    newRoleIds,
    AccessErrorMessage.UnknownRole,
  );

  const citizenIds = [
    ...new Set(
      grants.flatMap(({ grantee }) =>
        grantee.kind === AccessGranteeKind.Citizen ? [grantee.citizenId] : [],
      ),
    ),
  ];
  if (citizenIds.length > 0) {
    const existingCitizenCount = await context.prisma.citizen.count({
      where: { id: { in: citizenIds }, ...ACTIVE_CITIZEN_WHERE },
    });
    if (existingCitizenCount !== citizenIds.length)
      throw new ValidationError(AccessErrorMessage.UnknownCitizen);
  }

  if (
    grants.some(
      ({ grantee }) =>
        grantee.kind === AccessGranteeKind.Position &&
        (grantee.positionId === null ||
          !target.positionIds.has(grantee.positionId)),
    )
  )
    throw new ValidationError(AccessErrorMessage.UnknownPosition);
};

/**
 * The checks and the write of the new grants of a loaded item, and the entry
 * in the system log. `buildGrants` runs after the check of the access, thus
 * its errors (for example a conflict) do not tell more than a refusal.
 */
const writeTargetGrants = async (
  context: ApplicationContext,
  actor: Actor,
  item: AccessGrantItem,
  target: AccessTarget,
  buildGrants: () => readonly AccessGrant[],
): Promise<ReplaceAccessGrantsOutput> => {
  if (!target.canChangeAccess)
    throw new ForbiddenError("The user cannot change the access of the item");

  const grants = buildGrants();
  const problem = findAccessGrantsProblem(target.configuration, grants);
  if (problem !== null)
    throw new ValidationError(getAccessGrantsProblemMessage(problem));

  await requireValidGrantees(context, actor, target, grants);
  await target.validateGrants(grants);

  const output: ReplaceAccessGrantsOutput = {
    item_kind: item.kind,
    item_id: item.id,
    grants: grants.map(toAccessGrantOutput),
  };
  if (isSameAccessGrants(target.grants, grants)) return output;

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

  return output;
};

/**
 * Replaces all grants of an event template, a wiki page, a briefing page, an
 * event or a task. The actor needs `canChangeAccess` (Manage, plus the share
 * permission where the kind has one, or the override permission). The kind
 * configuration decides the allowed levels, grantee kinds and limits; the
 * event groups and the positions are grantees only of the briefing pages.
 * The settings of a page (visibility, editability, uploads) stay: the page
 * use cases change them.
 */
export const replaceAccessGrants = (
  context: ApplicationContext,
  actor: Actor,
  input: ReplaceAccessGrantsInput,
): Promise<ReplaceAccessGrantsOutput> =>
  withSpan(context, "replaceAccessGrants", async () => {
    const item = { kind: input.item_kind, id: input.item_id };
    const target = await loadAccessTarget(context, actor, item);

    return writeTargetGrants(context, actor, item, target, () =>
      input.grants.map(toAccessGrantOfInput),
    );
  });

export interface CurrentAccess {
  readonly grants: readonly AccessGrant[];
  /** Null: no owner */
  readonly ownerId: string | null;
}

/**
 * `replaceAccessGrants()` for a field that shows a part of the grants, for
 * example the managers of an event: `change` gets the current grants and
 * gives all grants of the item after the change. Thus a parallel change of
 * the other grants (for example the visibility of the event) stays.
 */
export const changeAccessGrants = (
  context: ApplicationContext,
  actor: Actor,
  item: AccessGrantItem,
  change: (current: CurrentAccess) => readonly AccessGrant[],
): Promise<ReplaceAccessGrantsOutput> =>
  withSpan(context, "changeAccessGrants", async () => {
    const target = await loadAccessTarget(context, actor, item);

    return writeTargetGrants(context, actor, item, target, () =>
      change({ grants: target.grants, ownerId: target.ownerId }),
    );
  });
