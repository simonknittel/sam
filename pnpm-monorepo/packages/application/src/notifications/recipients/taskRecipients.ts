import type { Prisma } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  resolveAccess,
  TASK_ACCESS,
  type PermissionSet,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
} from "../../access/accessGrantRows.js";
import { LOGIN_MANAGE_PERMISSION_SET } from "../../auth/clearedCitizens.js";
import {
  findCitizenIdsWithPermissions,
  findCitizensWithPermissions,
} from "../../auth/effectivePermissionsOfCitizens.js";
import type { ApplicationContext } from "../../context.js";
import type { Recipient } from "./recipient.js";

/**
 * The admin flag of a user does not count: the recipient rules read only the
 * roles
 */
export const TASK_RECEIVER_PERMISSION_SETS = [
  LOGIN_MANAGE_PERMISSION_SET,
  { resource: "task", operation: "read" },
] as const satisfies readonly PermissionSet[];

/**
 * A null in the list is a deleted citizen or a missing owner, for example the
 * deleted owner of a task
 */
export const findTaskReceivers = async (
  context: ApplicationContext,
  citizenIds: readonly (string | null)[],
  excludedCitizenId: string | null,
): Promise<Recipient[]> => {
  const candidateIds = citizenIds.filter(
    (citizenId): citizenId is string =>
      citizenId !== null && citizenId !== excludedCitizenId,
  );
  if (candidateIds.length <= 0) return [];

  const recipientIds = await findCitizenIdsWithPermissions(
    context,
    { id: { in: candidateIds } },
    TASK_RECEIVER_PERMISSION_SETS,
  );

  return Array.from(recipientIds, (citizenId) => ({ citizenId }));
};

/** The owner and the Manage grants of a task, for `findTaskManagerReceivers()` */
export const TASK_MANAGER_RECEIVER_SELECT = {
  ownerId: true,
  deletedAt: true,
  accessGrants: { select: ACCESS_GRANT_SELECT },
} as const satisfies Prisma.TaskSelect;

type TaskManagerReceiverRow = Prisma.TaskGetPayload<{
  select: typeof TASK_MANAGER_RECEIVER_SELECT;
}>;

/**
 * The owner and the managers of a task: the citizens of the Manage grants and
 * the members of the roles of the Manage grants (see `resolveTaskAccess()`),
 * without the holders of `task;manage`, who are too many
 */
export const findTaskManagerReceivers = async (
  context: ApplicationContext,
  task: TaskManagerReceiverRow,
  excludedCitizenId: string | null,
): Promise<Recipient[]> => {
  const grants = toAccessGrants(task.accessGrants).filter(
    ({ level }) => level === AccessLevel.Manage,
  );
  const citizenIds = grants.flatMap(({ grantee }) =>
    grantee.kind === AccessGranteeKind.Citizen ? [grantee.citizenId] : [],
  );
  const roleIds = grants.flatMap(({ grantee }) =>
    grantee.kind === AccessGranteeKind.Role ? [grantee.roleId] : [],
  );
  const roleWhere: Prisma.RoleWhereInput = { id: { in: roleIds } };

  /**
   * A superset: a Prisma where cannot compare the level of a role assignment
   * with the maximum level of the role, and the roles expand one level through
   * the inheritance. The engine decides with the effective roles.
   */
  const candidates = await findCitizensWithPermissions(
    context,
    {
      AND: [
        {
          OR: [
            {
              id: {
                in: [...(task.ownerId ? [task.ownerId] : []), ...citizenIds],
              },
            },
            {
              roleAssignments: {
                some: {
                  role: { OR: [roleWhere, { inherits: { some: roleWhere } }] },
                },
              },
            },
          ],
        },
        excludedCitizenId === null ? {} : { id: { not: excludedCitizenId } },
      ],
    },
    TASK_RECEIVER_PERMISSION_SETS,
  );

  return Array.from(candidates)
    .filter(
      ([citizenId, { roleIds: effectiveRoleIds }]) =>
        resolveAccess({
          configuration: TASK_ACCESS,
          item: {
            ownerId: task.ownerId,
            deletedAt: task.deletedAt,
            grants,
          },
          viewer: {
            citizenId,
            roleIds: effectiveRoleIds,
            hasOverridePermission: false,
            hasSharePermission: false,
          },
        }).canManage,
    )
    .map(([citizenId]) => ({ citizenId }));
};
