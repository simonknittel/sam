import {
  AccessItemKind,
  AccessLevel,
  AuditEventType,
  FLOW_ACCESS,
  findAccessGrantsProblem,
  toRoleAccessGrants,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { getAccessGrantsProblemMessage } from "../access/accessErrors.js";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import { requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { CareerErrorMessage } from "./careerErrors.js";
import { flowIdSchema } from "./flowContext.js";

const roleIdsSchema = z.array(idSchema).max(FLOW_ACCESS.maximumRoleGrants);

export const updateFlowRoleAccessInputSchema = z.object({
  flow_id: flowIdSchema,
  read_role_ids: roleIdsSchema,
  update_role_ids: roleIdsSchema,
});

export type UpdateFlowRoleAccessInput = z.infer<
  typeof updateFlowRoleAccessInputSchema
>;

export interface UpdateFlowRoleAccessOutput {
  readonly flow_id: string;
  /** Without the roles that have the edit tier */
  readonly read_role_ids: readonly string[];
  readonly update_role_ids: readonly string[];
}

/**
 * Replaces the role grants of a flow: the read tier gives View, the edit
 * tier gives Edit. Only `career;manage` changes the access (see
 * `FLOW_ACCESS`).
 */
export const updateFlowRoleAccess = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateFlowRoleAccessInput,
): Promise<UpdateFlowRoleAccessOutput> =>
  withSpan(context, "updateFlowRoleAccess", async () => {
    requirePermission(actor, "career", "manage");

    const flow = await context.prisma.flow.findFirst({
      where: { id: input.flow_id, deletedAt: null },
      select: { id: true },
    });
    if (!flow) throw new NotFoundError(CareerErrorMessage.FlowNotFound);

    /**
     * Edit includes View, thus a role in both tiers gets exactly one grant
     * with the higher level
     */
    const updateRoleIds = [...new Set(input.update_role_ids)];
    const readRoleIds = [
      ...new Set(
        input.read_role_ids.filter((roleId) => !updateRoleIds.includes(roleId)),
      ),
    ];
    const grants = [
      ...toRoleAccessGrants(readRoleIds, AccessLevel.View),
      ...toRoleAccessGrants(updateRoleIds, AccessLevel.Edit),
    ];

    const problem = findAccessGrantsProblem(FLOW_ACCESS, grants);
    if (problem !== null)
      throw new ValidationError(getAccessGrantsProblemMessage(problem));

    const roleIds = [...readRoleIds, ...updateRoleIds];
    const existingRoles = await context.prisma.role.count({
      where: { id: { in: roleIds } },
    });
    if (existingRoles !== roleIds.length)
      throw new ValidationError(CareerErrorMessage.UnknownRole);

    const citizenId = actor.citizen?.id ?? null;

    await context.prisma.$transaction(async (transaction) => {
      await replaceAccessGrantsInTransaction(
        transaction,
        { kind: AccessItemKind.Flow, id: flow.id },
        grants,
        citizenId,
      );

      await transaction.flow.update({
        where: { id: flow.id },
        data: { updatedById: citizenId },
        select: { id: true },
      });
    });

    await context.audit.create([
      {
        type: AuditEventType.CAREER_FLOW_ROLE_ACCESS_UPDATED,
        data: { flowId: flow.id, readRoleIds, updateRoleIds },
        createdById: actor.userId,
      },
    ]);

    return {
      flow_id: flow.id,
      read_role_ids: readRoleIds,
      update_role_ids: updateRoleIds,
    };
  });
