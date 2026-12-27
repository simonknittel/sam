# Permissions

The permission logic is in [packages/domain/src/permissions](../../pnpm-monorepo/packages/domain/src/permissions). These rules are not easy to see in the code:

- **Inheritance has one level.** A role gets the permissions of the roles that it inherits directly (`resolveEffectiveRoles`), but not the permissions that these roles inherit. Thus a cycle between roles is harmless. Only a role that inherits itself is not permitted.
- **`manage` includes all operations of a resource**, also `negate` (`comparePermissionSets`). It does not include a permission string with more attributes: `task;manage` does not give `task;read;taskDeleted=1`. To find out if a role has a negation, compare the literal permission string.
- **Scoped and unscoped permissions never match.** `authorize("otherRole", "read")` without a `roleId` fails for a user who has only `otherRole;read;roleId=…`.
- **`citizen;read` controls all citizen pickers.** Without it, the app hides the citizen pickers, also the citizen pickers of the managers and the shares.
- **When you copy content into a different container, check the permissions of the target.** Example: in an event template, the owner can read all briefing pages. Thus "save event as template" requires the permission to manage the event, not only to read it.
- **A Prisma `where` cannot compare the level of a role assignment with the maximum level of the role.** Use the query only to make the list smaller. Then decide in memory with `resolveEffectiveRoles` (example: `buildEventMemberCandidatesWhere()` and `isInEventSet()`).
- **Admin mode** requires the cookie `enable_admin=1`, which the admin toolbar sets. A user without a citizen gets no permissions from roles.

## Owner, managers and grants

Some items also give access per item, for example an event or a wiki page. See [Item access](./item-access.md#items-managed-by-this-system).

## Add a permission

Add one entry to `PERMISSION_CATALOG` in [permissionCatalog.ts](../../pnpm-monorepo/packages/domain/src/permissions/permissionCatalog.ts). The interface [`CatalogPermission`](../../pnpm-monorepo/packages/domain/src/permissions/permissionCatalog.ts) describes the fields. The permission editor of the role page, the permission matrix and the MCP catalog (the tool `get_permission_catalog` and the skill `sam-permissions`) show the entry. The catalog only offers the checkbox: the code that the permission controls must check it.

- [permissionEditorTabs.fixture.json](../../pnpm-monorepo/packages/domain/src/permissions/permissionEditorTabs.fixture.json) holds the strings that each tab of the editor must keep, because roles have these strings. A new entry needs no change of the fixture. If you remove a permission or move it to a different tab, change the fixture too.
- If the permission requires the two-factor authentication, also add it to `TWO_FACTOR_AUTHENTICATION_PERMISSION_SETS` ([twoFactorAuthentication.ts](../../pnpm-monorepo/packages/domain/src/users/twoFactorAuthentication.ts)).
- A new tab in `PERMISSION_TABS` ([permissionTabs.ts](../../pnpm-monorepo/packages/domain/src/permissions/permissionTabs.ts)) also needs an icon in `PERMISSION_TAB_ICONS` ([permissionTabIcons.ts](../../pnpm-monorepo/apps/app/src/modules/roles/components/PermissionEditor/permissionTabIcons.ts)).
