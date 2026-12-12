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

Event templates, wiki pages, briefing pages, events, tasks and career flows also give access per item. See [Item access](./item-access.md).

## Add a permission

Add one entry to `PERMISSION_CATALOG` in [permissionCatalog.ts](../../pnpm-monorepo/packages/domain/src/permissions/permissionCatalog.ts). The permission editor of the role page, the permission matrix and the MCP catalog (the tool `get_permission_catalog` and the skill `sam-permissions`) show it. The catalog only offers the checkbox: the code that the permission controls must check it.

| Field | Content |
| --- | --- |
| `permissionString` | The stored string. It must agree with `PERMISSION_STRING_PATTERN`, the CHECK constraint of the database. |
| `section` | The column group of the permission matrix and the section of the MCP catalog. |
| `title` | German. The permission matrix and the MCP catalog show it. It is also the accessible name of the checkbox. |
| `shortLabel` | Optional. German. The editor shows it in place of the title, in the context of the group or the tab (example: "Eintragen" in the tab "Strafpunkte"). |
| `description` | Optional. German. The editor shows it below the label (layout `List`) or in a tooltip (layout `Grid`). |
| `tab` | The tab of the editor. |
| `group` | The group in the tab. All entries of a group must have the same tab. |
| `order` | The position in the tab, unique in the tab. The entries of a group must be next to each other in this order. The first entry of a group also gives the position of the group. |

The tabs and the groups are in [permissionTabs.ts](../../pnpm-monorepo/packages/domain/src/permissions/permissionTabs.ts):

- A new group needs an entry in `PERMISSION_GROUPS`: an optional title and a layout. `List` shows one row for each permission. `Grid` shows the permissions side by side, for example the operations on one resource. A group without a title shows its entries without a frame.
- A new tab needs an entry in `PERMISSION_TABS` and an icon in `PERMISSION_TAB_ICONS` ([permissionTabIcons.ts](../../pnpm-monorepo/apps/app/src/modules/roles/components/PermissionEditor/permissionTabIcons.ts)).

The rules of `isPermissionRule()` are not in the catalog. Their editors (`NoteRuleEditor` and `RoleRuleEditor`) are in the tabs Citizen and Sonstiges (`PermissionTabs.tsx`).

The tests in `permissionCatalog.test.ts` check these fields. [permissionEditorTabs.fixture.json](../../pnpm-monorepo/packages/domain/src/permissions/permissionEditorTabs.fixture.json) holds the strings that each tab must keep, because roles have these strings. A new entry needs no change of the fixture. If you remove a permission or move it to a different tab, change the fixture too.

If the permission requires the two-factor authentication, also add it to `TWO_FACTOR_AUTHENTICATION_PERMISSION_SETS` ([twoFactorAuthentication.ts](../../pnpm-monorepo/packages/domain/src/users/twoFactorAuthentication.ts)).
