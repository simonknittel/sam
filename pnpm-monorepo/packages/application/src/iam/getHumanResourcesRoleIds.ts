import { SettingKey } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { readSettingValue } from "../settings/readSettings.js";
import { withSpan } from "../withSpan.js";

/**
 * The ids of deleted roles stay in the setting and are dropped here. No
 * permission check, see the README.
 */
export const getHumanResourcesRoleIds = (
  context: ApplicationContext,
): Promise<string[]> =>
  withSpan(context, "getHumanResourcesRoleIds", async () => {
    const roleIds = await readSettingValue(
      context,
      SettingKey.HumanResourcesRoleIds,
    );
    if (roleIds.length === 0) return [];

    const existingRoles = await context.prisma.role.findMany({
      where: { id: { in: roleIds } },
      select: { id: true },
    });
    const existingRoleIds = new Set(existingRoles.map((role) => role.id));

    return roleIds.filter((roleId) => existingRoleIds.has(roleId));
  });
