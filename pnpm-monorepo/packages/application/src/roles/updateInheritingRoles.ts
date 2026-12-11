import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import { requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { rethrowRecordNotFound, ValidationError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { RoleErrorMessage } from "./roleErrors.js";
import { MAXIMUM_ROLE_RELATIONS } from "./roleInputSchemas.js";

export const updateInheritingRolesInputSchema = z.object({
  role_id: idSchema,
  inheriting_role_ids: z
    .array(idSchema)
    .max(MAXIMUM_ROLE_RELATIONS)
    .describe(
      "All roles that get the permissions of the role after the change. The list replaces the inheriting roles.",
    ),
});

export type UpdateInheritingRolesInput = z.infer<
  typeof updateInheritingRolesInputSchema
>;

export interface UpdateInheritingRolesOutput {
  readonly id: string;
  readonly inheriting_role_ids: string[];
}

/** The reverse direction of `updateRoleInheritance` */
export const updateInheritingRoles = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateInheritingRolesInput,
): Promise<UpdateInheritingRolesOutput> =>
  withSpan(context, "updateInheritingRoles", async () => {
    requirePermission(actor, "role", "manage");

    /** See `updateRoleInheritance` */
    if (input.inheriting_role_ids.includes(input.role_id))
      throw new ValidationError(RoleErrorMessage.SelfInheritance);

    const role = await rethrowRecordNotFound(
      () =>
        context.prisma.role.update({
          where: { id: input.role_id },
          data: {
            inheritedBy: {
              set: input.inheriting_role_ids.map((id) => ({ id })),
            },
          },
          select: { id: true, inheritedBy: { select: { id: true } } },
        }),
      RoleErrorMessage.NotFound,
    );

    await context.audit.create([
      {
        type: AuditEventType.ROLE_INHERITING_ROLES_UPDATED,
        data: { roleId: role.id },
        createdById: actor.userId,
      },
    ]);

    return {
      id: role.id,
      inheriting_role_ids: role.inheritedBy.map(
        (inheritingRole) => inheritingRole.id,
      ),
    };
  });
