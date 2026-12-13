import {
  comparePermissionSets,
  type AccessItemKindConfiguration,
  type AccessViewer,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { EffectiveRoles } from "../auth/getEffectiveRolesOfCitizen.js";

/**
 * The admin mode is part of `authorize()`, thus it gives the override
 * permission of each kind
 */
export const toAccessViewer = (
  actor: Pick<Actor, "citizen" | "roleIds" | "authorize">,
  configuration: AccessItemKindConfiguration,
): AccessViewer => ({
  citizenId: actor.citizen?.id ?? null,
  roleIds: actor.roleIds,
  hasOverridePermission: actor.authorize(
    configuration.overridePermission.resource,
    configuration.overridePermission.operation,
  ),
  hasSharePermission:
    configuration.sharePermission !== null &&
    actor.authorize(
      configuration.sharePermission.resource,
      configuration.sharePermission.operation,
    ),
});

/**
 * The viewer of a citizen other than the actor, from the effective roles of
 * the citizen (see `loadEffectivePermissionsOfCitizens()`), without the
 * admin mode. Undefined permissions: a citizen without role assignments.
 */
export const toAccessViewerOfCitizen = (
  citizenId: string,
  permissions: Pick<EffectiveRoles, "roleIds" | "permissionSets"> | undefined,
  configuration: AccessItemKindConfiguration,
): AccessViewer => ({
  citizenId,
  roleIds: permissions?.roleIds ?? new Set(),
  hasOverridePermission:
    permissions !== undefined &&
    comparePermissionSets(
      configuration.overridePermission,
      permissions.permissionSets,
    ),
  hasSharePermission:
    permissions !== undefined &&
    configuration.sharePermission !== null &&
    comparePermissionSets(
      configuration.sharePermission,
      permissions.permissionSets,
    ),
});
