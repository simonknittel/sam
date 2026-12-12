import {
  ACTIVE_CITIZEN_WHERE,
  AccessGranteeKind,
  AuditEventType,
  findAccessGrantsProblem,
  isSameAccessGrants,
  toAuditAccessGrants,
  type AccessGrant,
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
import type { AccessTarget } from "./accessTarget.js";
import { loadAccessTarget } from "./accessTargets.js";

export const replaceAccessGrantsInputSchema = accessItemGrantsInputSchema;

export type ReplaceAccessGrantsInput = z.infer<
  typeof replaceAccessGrantsInputSchema
>;

export interface ReplaceAccessGrantsOutput {
  readonly item_kind: ReplaceAccessGrantsInput["item_kind"];
  readonly item_id: string;
  readonly grants: AccessGrantOutput[];
}

/**
 * A role that the item does not have yet must be visible for the actor, like
 * in the role pickers. A citizen must exist and not be deleted. A position
 * must be a position of the lineup of the item.
 */
const requireValidGrantees = async (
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
    const target = await loadAccessTarget(context, actor, {
      kind: input.item_kind,
      id: input.item_id,
    });
    if (!target.canChangeAccess)
      throw new ForbiddenError("The user cannot change the access of the item");

    const grants = input.grants.map(toAccessGrantOfInput);
    const problem = findAccessGrantsProblem(target.configuration, grants);
    if (problem !== null)
      throw new ValidationError(getAccessGrantsProblemMessage(problem));

    await requireValidGrantees(context, actor, target, grants);
    await target.validateGrants(grants);

    const output: ReplaceAccessGrantsOutput = {
      item_kind: input.item_kind,
      item_id: input.item_id,
      grants: grants.map(toAccessGrantOutput),
    };
    if (isSameAccessGrants(target.grants, grants)) return output;

    await target.writeGrants(grants);

    await context.audit.create([
      {
        type: AuditEventType.ACCESS_GRANTS_REPLACED,
        data: {
          itemKind: input.item_kind,
          itemId: input.item_id,
          previousGrants: toAuditAccessGrants(target.grants),
          grants: toAuditAccessGrants(grants),
          ...target.auditScope,
        },
        createdById: actor.userId,
      },
    ]);

    return output;
  });
