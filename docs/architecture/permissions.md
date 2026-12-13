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

Event templates, wiki pages (with the briefing pages of events and templates), events and tasks also give access per item. The rules are in [packages/domain/src/access](../pnpm-monorepo/packages/domain/src/access): one configuration for each item kind (`accessItemKind.ts`) and one engine (`resolveAccess()`).

- **Owner**: the column `ownerId` of the item, not a grant. The owner has the level Manage. NULL means "no owner": then only the grants and the override permission apply. A new event, template, task or top-level wiki page gets its creator as the owner; an event from Discord gets the citizen with the Discord ID of the Discord creator. `createdById` gives no rights. A wiki page without an owner takes the owner of its parent page. A briefing page has no owner: the managers of the event manage it.
- **Grants**: the table `AccessGrant`, one row for each grantee of an item (on an event: for each grantee and level), with one level. Levels: View (for a template also: create events from it), Edit, Manage (the settings, the access and the deletion). A higher level includes the lower ones. Grantees: a citizen, a role (the effective roles of the viewer, after the inheritance and the level gate), everyone, and on briefing pages the groups of the event (viewers, participants, a lineup position with its sub-positions; the managers of the event need no grant). The managers of an item are the grantees of its Manage grants.
- **Configuration of a kind**: the allowed levels and grantee kinds, the limits of role and citizen grants, the override permission and the optional share permission. The engine ignores a grant that the configuration does not allow.

  | Kind | Levels | Grantees | Override | Share permission |
  |---|---|---|---|---|
  | Event template | View, Edit, Manage | citizen, role, everyone | `event;manage` | `eventTemplateShare;manage` |
  | Wiki page | View, Edit, Manage | citizen, role, everyone | `wiki;manage` | – |
  | Briefing page | View, Edit | the groups of the event | `event;manage` | – |
  | Event | View, Manage | citizen, role, everyone | `event;manage` | – |
  | Task | Manage | citizen, role | `task;manage` | – |

- **Override permission**: gives Manage on all items of the kind, the change of the access and the transfer of the owner.
- **Change of the access**: Manage, plus the share permission where the kind has one. The override permission is enough alone. `changeAccessGrants` changes a part of the grants of a template, an event or a task (for example the managers field) and keeps the other grants. The permission dialogs of the wiki and the briefing pages have their own use cases, because they also change the settings of the page.
- **Transfer of the owner**: only the owner and the override permission (`transferAccessOwner` for templates, events and tasks, the permission dialog for wiki pages). The share permission is not necessary. The transfer removes the citizen Manage grant of the new owner.
- **Deleted items**: a deleted template gives access only to its owner and the override permission. A deleted event or task gives access to nobody. A deleted wiki page keeps its access (trash).
- **Wiki settings**: a grant gives View only while the visibility of its page is RESTRICTED, and Edit only while the editability is RESTRICTED. Manage always counts and adds down the page tree. A page never gives more View or Edit than its parent page.
- **Events**: an "everyone" View grant makes an event public. The View grants (the visibility) and the Manage grants (the managers) are separate fields: a role can be in both, and the removal of a manager removes only its Manage grant. [packages/domain/src/events/eventMembership.ts](../pnpm-monorepo/packages/domain/src/events/eventMembership.ts) defines the sets owner, managers, participants and viewers once, for the checks and for the database filters. `event;manage` counts as a manager everywhere, except in the event membership of the Remote Control Program and in the recipients of the notifications: a holder gets the notifications of an event only as its owner, a manager or a viewer through its grants, and the notifications of the organizers only as the owner or a manager.
- **Briefing pages**: while the participation of the event is off, the groups participants and position give nothing: only the managers have access.
