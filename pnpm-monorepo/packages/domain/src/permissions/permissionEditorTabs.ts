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

export interface PermissionEditorPermission extends CatalogPermission {
  /** German. The short label, else the title. */
  readonly label: string;
}

export interface PermissionEditorGroup extends PermissionGroupDefinition {
  readonly group: PermissionGroup;
  /** In the order of the editor */
  readonly permissions: readonly PermissionEditorPermission[];
}

export interface PermissionEditorTab extends PermissionTabDefinition {
  /** In the order of the editor */
  readonly groups: readonly PermissionEditorGroup[];
}

const PERMISSION_EDITOR_GROUPS: readonly PermissionEditorGroup[] = Array.from(
  Map.groupBy(PERMISSION_CATALOG, (permission) => permission.group),
  ([group, permissions]) => ({
    ...PERMISSION_GROUPS[group],
    group,
    permissions: permissions.map((permission) => ({
      ...permission,
      label: permission.editorLabel ?? permission.title,
    })),
  }),
);

/** The tabs of the permission editor with their groups and checkboxes */
export const PERMISSION_EDITOR_TABS: readonly PermissionEditorTab[] =
  PERMISSION_TABS.map((tabDefinition) => ({
    ...tabDefinition,
    groups: PERMISSION_EDITOR_GROUPS.filter(
      (group) => group.tab === tabDefinition.tab,
    ),
  }));
