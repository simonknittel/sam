import {
  PERMISSION_CATALOG,
  type CatalogPermission,
} from "./permissionCatalog.js";
import {
  PERMISSION_GROUPS,
  PERMISSION_TABS,
  type PermissionGroup,
  type PermissionGroupDefinition,
  type PermissionTabDefinition,
} from "./permissionTabs.js";

export interface PermissionEditorGroup extends PermissionGroupDefinition {
  readonly group: PermissionGroup;
  /** In the order of the editor */
  readonly permissions: readonly CatalogPermission[];
}

export interface PermissionEditorTab extends PermissionTabDefinition {
  /** In the order of the editor */
  readonly groups: readonly PermissionEditorGroup[];
}

const groupInOrder = (permissions: readonly CatalogPermission[]) => {
  const groups: (PermissionEditorGroup & {
    readonly permissions: CatalogPermission[];
  })[] = [];

  for (const permission of permissions.toSorted(
    (first, second) => first.order - second.order,
  )) {
    const lastGroup = groups.at(-1);

    if (lastGroup?.group === permission.group) {
      lastGroup.permissions.push(permission);
    } else {
      groups.push({
        ...PERMISSION_GROUPS[permission.group],
        group: permission.group,
        permissions: [permission],
      });
    }
  }

  return groups;
};

/** The tabs of the permission editor with their groups and checkboxes */
export const PERMISSION_EDITOR_TABS: readonly PermissionEditorTab[] =
  PERMISSION_TABS.map((tabDefinition) => ({
    ...tabDefinition,
    groups: groupInOrder(
      PERMISSION_CATALOG.filter(
        (permission) => permission.tab === tabDefinition.tab,
      ),
    ),
  }));
