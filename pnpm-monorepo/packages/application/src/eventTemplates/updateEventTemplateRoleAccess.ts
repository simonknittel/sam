import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  AuditEventType,
  EVENT_MAX_VISIBILITY_ROLES,
  EVENT_TEMPLATE_ACCESS,
  findAccessGrantsProblem,
  mergeAccessGrants,
  type AccessGrant,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { getAccessGrantsProblemMessage } from "../access/accessErrors.js";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { rethrowRecordNotFound, ValidationError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { requireShareableEventTemplate } from "./eventTemplateAccess.js";
import { EventTemplateErrorMessage } from "./eventTemplateErrors.js";

/** A template shares with at most as many roles as an event is visible to */
const roleIdsSchema = z.array(idSchema).max(EVENT_MAX_VISIBILITY_ROLES);

export const updateEventTemplateRoleAccessInputSchema = z.object({
  template_id: idSchema,
  read_role_ids: roleIdsSchema,
  edit_role_ids: roleIdsSchema,
});

export type UpdateEventTemplateRoleAccessInput = z.infer<
  typeof updateEventTemplateRoleAccessInputSchema
>;

export interface UpdateEventTemplateRoleAccessOutput {
  readonly template_id: string;
  /** The roles that read and use the template, without the edit roles */
  readonly read_role_ids: string[];
  readonly edit_role_ids: string[];
}

/**
 * The form shows the View and Edit grants of the roles. The other grants
 * (citizens, everyone and the Manage grants of the roles) stay.
 */
const isShownInRoleForm = ({ grantee, level }: AccessGrant) =>
  grantee.kind === AccessGranteeKind.Role && level !== AccessLevel.Manage;

const toRoleGrants = (
  roleIds: readonly string[],
  level: AccessLevel,
): AccessGrant[] =>
  roleIds.map((roleId) => ({
    grantee: { kind: AccessGranteeKind.Role, roleId },
    level,
  }));

export const updateEventTemplateRoleAccess = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateEventTemplateRoleAccessInput,
): Promise<UpdateEventTemplateRoleAccessOutput> =>
  withSpan(context, "updateEventTemplateRoleAccess", async () => {
    const { template, grants: previousGrants } =
      await requireShareableEventTemplate(context, actor, input.template_id);

    /**
     * Edit includes View, so a role listed in both tiers gets exactly one
     * grant with the higher level
     */
    const editRoleIds = [...new Set(input.edit_role_ids)];
    const editRoleIdSet = new Set(editRoleIds);
    const readRoleIds = [
      ...new Set(
        input.read_role_ids.filter((roleId) => !editRoleIdSet.has(roleId)),
      ),
    ];

    const roleIds = [...readRoleIds, ...editRoleIds];
    const existingRoleCount = await context.prisma.role.count({
      where: { id: { in: roleIds } },
    });
    if (existingRoleCount !== roleIds.length)
      throw new ValidationError(EventTemplateErrorMessage.UnknownRole);

    /** A kept Manage grant of a role wins over a new grant of the role */
    const grants = mergeAccessGrants([
      ...previousGrants.filter((grant) => !isShownInRoleForm(grant)),
      ...toRoleGrants(readRoleIds, AccessLevel.View),
      ...toRoleGrants(editRoleIds, AccessLevel.Edit),
    ]);
    /** For example more role grants than the kind allows */
    const problem = findAccessGrantsProblem(EVENT_TEMPLATE_ACCESS, grants);
    if (problem !== null)
      throw new ValidationError(getAccessGrantsProblemMessage(problem));

    /**
     * The error of the condition on `deletedAt` (see `updateEventTemplate()`)
     * rolls back the whole transaction
     */
    const citizenId = actor.citizen?.id ?? null;
    await rethrowRecordNotFound(
      () =>
        context.prisma.$transaction(async (transaction) => {
          await transaction.eventTemplate.update({
            where: { id: template.id, deletedAt: null },
            data: { updatedById: citizenId },
            select: { id: true },
          });

          await replaceAccessGrantsInTransaction(
            transaction,
            { kind: AccessItemKind.EventTemplate, id: template.id },
            grants,
            citizenId,
          );
        }),
      EventTemplateErrorMessage.NotFound,
    );

    await context.audit.create([
      {
        type: AuditEventType.EVENT_TEMPLATE_ROLE_ACCESS_UPDATED,
        data: {
          templateId: template.id,
          readRoleIds,
          editRoleIds,
        },
        createdById: actor.userId,
      },
    ]);

    return {
      template_id: template.id,
      read_role_ids: readRoleIds,
      edit_role_ids: editRoleIds,
    };
  });
