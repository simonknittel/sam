import { getAccessManagers, type PermissionSet } from "@sam-monorepo/domain";
import {
  getAccessOwnerId,
  toAccessGrants,
} from "../../access/accessGrantRows.js";
import { buildRoleHolderWhere } from "../../access/accessGrantWhere.js";
import { LOGIN_MANAGE_PERMISSION_SET } from "../../auth/clearedCitizens.js";
import {
  findCitizenIdsWithPermissions,
  findCitizensWithPermissions,
} from "../../auth/effectivePermissionsOfCitizens.js";
import type { ApplicationContext } from "../../context.js";
import type { TaskAccessRow } from "../../tasks/taskRules.js";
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

/**
 * The owner and the managers of a task: the citizens of the Manage grants and
 * the members of the roles of the Manage grants (see `resolveTaskAccess()`),
 * without the holders of `task;manage`, who are too many. A deleted task has
 * no managers.
 */
export const findTaskManagerReceivers = async (
  context: ApplicationContext,
  task: TaskAccessRow,
  excludedCitizenId: string | null,
): Promise<Recipient[]> => {
  if (task.deletedAt !== null) return [];

  const managers = getAccessManagers(toAccessGrants(task.accessGrants));
  const ownerId = getAccessOwnerId(task.accessGrants);
  const citizenIds = new Set([
    ...(ownerId ? [ownerId] : []),
    ...managers.citizenIds,
  ]);
  const candidates = await findCitizensWithPermissions(
    context,
    {
      AND: [
        {
          OR: [
            { id: { in: [...citizenIds] } },
            buildRoleHolderWhere({ id: { in: [...managers.roleIds] } }),
          ],
        },
        excludedCitizenId === null ? {} : { id: { not: excludedCitizenId } },
      ],
    },
    TASK_RECEIVER_PERMISSION_SETS,
  );

  return Array.from(candidates)
    .filter(
      ([citizenId, { roleIds }]) =>
        citizenIds.has(citizenId) ||
        managers.roleIds.some((roleId) => roleIds.has(roleId)),
    )
    .map(([citizenId]) => ({ citizenId }));
};
