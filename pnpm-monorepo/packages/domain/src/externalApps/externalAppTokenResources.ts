import {
  PERMISSION_CATALOG,
  PERMISSION_RULE_RESOURCES,
} from "../permissions/permissionCatalog.js";
import type { PermissionSet } from "../permissions/PermissionSet.js";
import { transformPermissionStringToPermissionSet } from "../permissions/transformPermissionStringToPermissionSet.js";

/**
 * The resources that a role can have permissions for. The token of an external
 * app contains the permission strings of the selected ones.
 */
export const EXTERNAL_APP_TOKEN_RESOURCES: readonly PermissionSet["resource"][] =
  [
    ...new Set([
      ...PERMISSION_CATALOG.map(
        ({ permissionString }) =>
          transformPermissionStringToPermissionSet(permissionString).resource,
      ),
      ...PERMISSION_RULE_RESOURCES,
    ]),
  ].toSorted();

export const isExternalAppTokenResource = (
  value: string,
): value is PermissionSet["resource"] =>
  (EXTERNAL_APP_TOKEN_RESOURCES as readonly string[]).includes(value);
