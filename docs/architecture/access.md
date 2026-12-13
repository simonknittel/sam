# Access

The access system gives access to single items: an owner, managers and grants. It adds to the role permissions (see [Permissions](./permissions.md)). For the place of the packages, see the [architecture overview](./README.md).

## Concepts

### Item kinds

Each item kind has one configuration (`AccessItemKindConfiguration`). For the values of each kind, see [Items managed by this system](#items-managed-by-this-system).

| Field | Content |
| - | - |
| Override permission | A role permission that gives Manage on all items of the kind. |
| Share permission | A role permission that the owner and the managers also need to change the access. Optional. |
| Allowed levels | The engine ignores a grant of a different level. |
| Allowed grantee kinds | The engine ignores a grant of a different grantee kind. |
| Grants per grantee | One grant for each grantee, or one grant for each grantee and level. |
| Limits | The maximum number of role grants and of citizen grants of one item. |
| Deleted items | Who has access to a deleted item. |

### Owner

- The owner is the column `ownerId` of the item. It is not a grant.
- The owner has the level Manage and can transfer the owner.
- NULL means "no owner". Then only the grants and the override permission give access.
- The column `createdById` gives no access. It only records the creator.
- The owner has no own citizen grant on the item (see [No access stays behind](#no-access-stays-behind)).

### Grants

A grant gives one level on one item to one grantee. The grants are in the table `AccessGrant`.

| Level | Includes |
| - | - |
| View | See the item. |
| Edit | View, and change the content. |
| Manage | Edit, and change the settings and the access, and delete the item. |

| Grantee kind | Who |
| - | - |
| Citizen | One citizen. |
| Role | All citizens with the role in their effective roles: with the inherited roles and after the level gate of the role assignment. |
| Everyone | All users who can use the area of the item. The callers check the permission of the area, for example `event;read`. |
| Event viewers | All viewers of the event (see [Event membership sets](#event-membership-sets)). |
| Event participants | The active participants of the event. |
| Position | The citizens on a lineup position or on one of its sub-positions. |

- An "everyone" grant gives only View, on all kinds.
- The event groups (event viewers, event participants, position) are relative to the item. On a briefing page of an event, they are the groups of this event. On a briefing page of an event template, they have no effect: they take effect when a user creates an event from the template.
- A position grant whose position was deleted names nobody. Then only the managers keep access.
- Grants per grantee:
  - One grant for each grantee: the grant has the highest level of the grantee.
  - One grant for each grantee and level: each level is a field of its own. A change of one level never changes the grants of the other levels. The highest level of the grants of the grantee gives the access.

### Managers

- The managers of an item are the citizens and the roles of its Manage grants.
- All members of a manager role manage the item.
- The managers fields of the app and the tools of the MCP server do not show the owner as a manager.

### Override permission and share permission

- The override permission gives Manage on all items of the kind, the change of the access and the transfer of the owner.
- The admin mode gives the override permission of all kinds.
- Where a kind has a share permission, the owner and the managers need it to change the access.
- The holders of the override permission do not need the share permission.
- The transfer of the owner does not need the share permission.

### Deleted items

| Rule | Who has access to a deleted item |
| - | - |
| Unchanged | The same users as before the deletion. The trash needs this. |
| Owner and override | Only the owner and the holders of the override permission. The grants stay and take effect again after the restore. |
| Nobody | Nobody. Also not the owner and the holders of the override permission. |

### Limits

- One item has a maximum of 50 role grants and 100 citizen grants.
- With one grant for each grantee and level, the limits are for each level.

## How access resolves

### Highest level wins

- The owner and the holders of the override permission have the level Manage.
- All other viewers have the highest level of the grants that name them. No grant: no access.
- The capabilities:

  | Capability | Who |
  | - | - |
  | View | Level View or higher. |
  | Edit | Level Edit or higher. |
  | Manage | Level Manage. |
  | Change the access | The override permission, or the level Manage plus the share permission of the kind. |
  | Transfer the owner | The owner and the override permission. The managers cannot. |

### Page tree of the wiki

These rules apply to the pages of the global wiki and to the briefing pages:

- The settings of a page decide which grants count:
  - A grant gives View only while the visibility of its page is RESTRICTED.
  - A grant gives Edit only while the editability of its page is RESTRICTED.
  - A Manage grant always counts.
- The editability ALL gives Edit to all users who can read the page.
- INHERIT takes the value of the parent page. INHERIT on a page without a parent gives access only to the owner, the managers and the holders of full access.
- A page gives nothing to a user who cannot read its parent page. Thus the users of a page are always a part of the readers of its parent page.
- Manage adds down the tree: the effective owner and the Manage grantees of a page manage all its descendants.
- The effective owner of a page is the own owner of the nearest page up the tree. A page without an own owner takes the owner of its parent page.
- The upload settings have no grants. RESTRICTED gives the upload to the managers. EDITORS gives the upload to all users who can edit.

### Event membership sets

[`eventMembership.ts`](../../pnpm-monorepo/packages/domain/src/events/eventMembership.ts) defines the sets. Each set is a list of rules. The check of one event and the database filter of the lists use the same rules. A deleted event has no members.

| Set | Members |
| - | - |
| Owner | The owner of the event. |
| Managers | The owner, the citizens and the roles of the Manage grants, and as an option the holders of `event;manage`. |
| Participants | The active participants: a sign-up in the app or on Discord that is not cancelled. |
| Viewers | The owner, the grantees of the View and Manage grants, and as an option the holders of `event;manage`. An "everyone" grant names all holders of `event;read`. |

Where `event;manage` counts:

| Use | `event;manage` counts |
| - | - |
| The pages, the lists and the tools of the MCP server that show events | Yes |
| The changes of an event, its participants, its managers and its lineup | Yes |
| The briefing pages: full access to all pages | Yes |
| The open decisions about applications | Yes |
| The realtime channel of an event | Yes |
| The citizens that a manager can add or invite as participants | Yes |
| The notification recipients | Only for the citizens with a direct relation to the event (see below) |
| The event membership of the Remote Control Program | No |

The notification rules:

| Notifications | Recipients | `event;manage` counts |
| - | - | - |
| Organizer notifications: the answers to invitations, the sign-ups and cancellations, the applications, the position applications, the vacated positions, the briefing updates | The owner and the managers. | No |
| Broadcasts to all viewers: a new event, the published or changed briefing with the view audience "Alle" | The viewers. | No |
| Notifications to the participants: a change, a cancellation, the deletion, the published lineup, the reminders, the start, the published or changed briefing with the view audience "Teilnehmer" | The active participants, while they are viewers. | Yes |
| The published or changed briefing with the view audience "Aufstellung" | The citizens on the position or on one of its sub-positions, while they are viewers. | Yes |
| Notifications to one citizen: an invitation, an added or removed participation, an answered application, the citizen becomes a manager, a position that the citizen gets or loses | The citizen, while the citizen is a viewer. | Yes |
| Mentions on a briefing page | The citizen, while the citizen is a viewer and can read the page. | Yes |

- Each recipient also needs `login;manage` and `event;read`.
- `event;manage` is left out only where it would be the only reason for a notification. A citizen who sees a restricted event only through `event;manage` gets the notifications of a direct relation to the event: as a participant, on a position, as the citizen of a notification to one citizen, or through a mention.

## Changes to an item

### Replace the grants

- `changeAccessGrants()` replaces the grants of an event template, an event or a task. A builder gets the current grants and gives all grants after the change.
- Each app field changes only its part of the grants and keeps the other grants, also the grants that the actor cannot see:
  - The role editor of a template changes only the role grants.
  - The visibility field of an event changes only the View grants.
  - The managers field of an event or a task changes only the Manage grants.
- The checks of a change:
  - The actor can change the access.
  - The grants have no problem of the kind (`findAccessGrantsProblem()`): the level, the grantee kind, an "everyone" grant above View, a position grant without a position, a second grant of a grantee, the limits.
  - An added role must be visible to the actor (`otherRole;read` for the role).
  - An added citizen must exist and must not be deleted.
  - A kept grant stays valid, also for a role that the actor cannot see or a citizen who was deleted later. With one grant for each grantee, a lowered grant is also kept. With one grant for each grantee and level, only the same grantee and level is kept.
  - The rule of the kind: an event that did not end, a template that is not deleted, a task that is open.
- The permission dialogs of the wiki and of the briefing pages have their own use cases. They change the settings of the page and the grants in one transaction.

### Add and remove managers

- `updateAccessManagers()` adds or removes the managers of an event or a task.
- An add skips the owner and the existing managers.
- A removal refuses a citizen or a role that is not a manager (`NotManager`) and the owner (`OwnerNotRemovable`).
- A removal removes only the Manage grant. On an event, a removed manager role keeps the View grant of the visibility field.
- On an event, each added or removed citizen and role gets an activity entry (`MANAGER_ADDED`, `MANAGER_REMOVED`).
- On an event, each new citizen manager gets the notification `EventManagerAdded`, except the actor. The members of a new manager role get no notification.

### Transfer the owner

- Only the owner and the holders of the override permission can transfer the owner.
- The new owner must be a citizen that is not deleted.
- `transferAccessOwner()` transfers the owner of an event template, an event or a task. The permission dialog transfers the owner of a wiki page.
- The transfer removes all citizen grants of the new owner on the item.
- The previous owner keeps only the access of the grants.
- A briefing page has no owner to transfer.

### No access stays behind

- The owner has no own citizen grant on the item:
  - The transfer and the Discord sync delete all citizen grants of the new owner (`deleteOwnerGrants()`).
  - The permission dialog of a wiki page leaves out the citizen grants of the own owner of the page (`removeOwnerGrants()`), and its citizen pickers do not offer this owner. An inherited owner keeps the grants: the dialog of the page shows them.
  - An add of managers skips the owner, also in the form of a new task.
- The visibility field and the managers field of an event are separate levels. The removal of a manager removes only its Manage grant. The citizen keeps nothing, and the role keeps only its View grant from the visibility field.
- A cascade of the wiki dialog ("Auch auf Unterseiten anwenden", "Zusätzliche Manager der Unterseiten entfernen") lowers the grants of its tier on all descendants. A grant below View goes.
- The wiki dialog removes the role grants of the descendants whose roles cannot read the page above them after the change (`WIKI_PAGE_ROLE_ACCESS_PRUNED`). The citizen grants of the descendants stay: they give nothing, and the dialog shows them.
- A move of a wiki page or a briefing page removes all grants of the moved subtree. All its tiers become INHERIT. A page that moves to the top level of the wiki becomes RESTRICTED and keeps its own owner, or gets the actor as the owner.

### Concurrent changes

- Each write of the grants or of the owner locks the item row first (`lockAccessItem()`) and reads the grants and the owner again.
- The owner write names the previous owner in its condition. A transfer from an owner who is no longer the owner fails with `OwnerChanged`.
- The wiki dialog locks the page and all its descendants in the order of their ids.

### System log entries

| Event type | Written by |
| - | - |
| `ACCESS_GRANTS_REPLACED` | A change of the grants of an event template, an event or a task. The form of a new task with managers. A transfer that removes grants of the new owner. |
| `ACCESS_OWNER_TRANSFERRED` | A transfer of the owner of an event template, an event or a task. |
| `WIKI_PAGE_PERMISSIONS_UPDATED_V2` | The permission dialog of a wiki page: one entry for the page and one entry for each descendant of a cascade. |
| `WIKI_PAGE_OWNERSHIP_TRANSFERRED` | A change of the owner in the permission dialog of a wiki page, also for each descendant of the owner cascade. |
| `WIKI_PAGE_ROLE_ACCESS_PRUNED` | The removal of the role grants of the descendants that the wiki dialog makes. |
| `WIKI_PAGE_EVENT_SCOPES_UPDATED_V2` | The permission dialog of a briefing page of an event. |
| `WIKI_PAGE_TEMPLATE_SCOPES_UPDATED_V2` | The permission dialog of a briefing page of an event template. |
| `WIKI_PAGE_PERMISSIONS_RESET_BY_MOVE` | A move of a wiki page or a briefing page: one entry for each page of the moved subtree. |

The Discord sync writes no entry when it sets the owner of an event.

## Items managed by this system

| Kind | Owner | Levels | Grantee kinds | Override permission | Share permission | Deleted items |
| - | - | - | - | - | - | - |
| Event | Column `ownerId` (Organisator) | View, Manage | Citizen, Role, Everyone | `event;manage` | None | Nobody |
| Event template | Column `ownerId` (Besitzer) | View, Edit, Manage | Citizen, Role, Everyone | `event;manage` | `eventTemplateShare;manage` | Owner and override |
| Wiki page | Column `ownerId`, inherited down the tree (Besitzer) | View, Edit, Manage | Citizen, Role, Everyone | `wiki;manage` | None | Unchanged |
| Briefing page | None: the managers of the event | View, Edit | Event viewers, Event participants, Position | `event;manage` | None | Unchanged |
| Task | Column `ownerId` (Besitzer) | Manage | Citizen, Role | `task;manage` | None | Nobody |

Events have one grant for each grantee and level. All other kinds have one grant for each grantee.

### Events

- The View grants are the visibility, and the Manage grants are the managers.
- An "everyone" View grant makes the event public ("Öffentlich").
- A restricted event ("Eingeschränkt") needs a minimum of one visibility role.
- A role can be a visibility role and a manager role at the same time.
- The managers can change the event, its visibility, its participants, its managers and its lineup.
- A user who cannot see an event gets "not found", not "forbidden".
- After the end of the event, nobody changes its access or transfers its owner.
- A new event gets the creator as the owner. The visibility field of a new event from a template starts with the visibility of the template.
- An event from Discord gets an "everyone" View grant. The Discord sync sets the citizen with the Discord ID of the Discord creator as the owner while the event has no owner. The Discord creator gives no access without such a citizen.
- Places in the app:
  - The form of a new event and the tab "Einstellungen", section "Sichtbarkeit": the visibility field.
  - The tab "Teilnehmer", tile "Organisator": the icon button "Organisator übertragen".
  - The tab "Teilnehmer", tile "Manager": add and remove managers.

### Event templates

- View allows a user to see the template and to create events from it ("Lesen und verwenden").
- Edit also allows a user to change the master data, the lineup and the briefing ("Bearbeiten").
- Manage also allows a user to change the settings and to delete the template ("Verwalten"). With the share permission, a manager also changes the access.
- The app sets only role grants. The configuration also allows citizen and "everyone" grants, and the role editor keeps them.
- Nobody changes the access or the owner of a deleted template.
- The visibility settings of a template give no access to the template. They are the start value of the visibility field of a new event from the template.
- The templates list shows to the holders of `event;create` and `event;manage`, and to a user who can see one template that is not deleted.
- A new template, a copy of a template and a template from an event get the actor as the owner.
- Places in the app: the tab "Freigabe" of a template.
  - The tile "Rollen": the role editor with "Kein Zugriff", "Lesen und verwenden", "Bearbeiten" and "Verwalten". It shows only when the user can change the access.
  - The tile "Besitz": the button "Besitz übertragen". It shows only when the user can transfer the owner and has `citizen;read`, and the template is not deleted.

### Wiki pages

- The rules of the [page tree](#page-tree-of-the-wiki) apply.
- Manage allows a user to change the permissions and to rename, move and delete the page.
- A public page ("Öffentlich") is a page with the visibility RESTRICTED and an "everyone" View grant. Only a top-level page can be public.
- Each role and each citizen of the grants of a child page must be able to read the parent page.
- The owner of a child page must be able to read the parent page.
- A top-level page must have an own owner. The dialog checks this only on a change of the owner.
- A new top-level page gets the creator as the own owner and is RESTRICTED: only the owner sees it. A new child page has no own owner and inherits all tiers.
- The briefing pages share the storage of the wiki pages (`wikiPageId`), but they are a different kind.
- Places in the app: the button "Berechtigungen" of a page opens the permission dialog.
  - The section "Wer hat Zugriff?": the roles and the citizens with their tiers.
  - The section "Besitzer": the owner fields. They show only when the user can transfer the owner and has `citizen;read`.
  - The sections "Manager", "Lesen" and "Bearbeiten": a role picker and a citizen picker for each tier.
  - The section "Hochladen": the upload settings.

### Event briefing pages

- The rules of the [page tree](#page-tree-of-the-wiki) apply, without an owner.
- The managers of the event have full access to all pages, also the holders of `event;manage`.
- The column `ownerId` of a briefing page has no effect.
- Only the viewers of the event reach the briefing.
- The dialog sets one audience for each tier:

  | Audience | View | Edit |
  | - | - | - |
  | Geerbt | Visibility INHERIT | Editability INHERIT |
  | Manager | No grant | No grant |
  | Aufstellung | A Position View grant | A Position Edit grant |
  | Teilnehmer | An Event participants View grant | An Event participants Edit grant |
  | Alle | An Event viewers View grant | Editability ALL |

- The edit audience must stay inside the view audience.
- The root page cannot inherit. The view audience of the root page decides who sees the tab "Briefing".
- A new root page gives access only to the managers. The first view audience of the root page that is wider than the managers publishes the briefing.
- While the participation of the event is off, the audiences "Teilnehmer" and "Aufstellung" give nothing, and the dialog does not offer them.
- After the end of the event, nobody edits, uploads or changes the access.
- A change of a page needs no cascade: the gate of the parent page limits the children.
- On a briefing page of an event template, the access of the template applies: a user who can see the template reads all pages, and a user who can edit the template manages all pages. A copy into an event takes the grants along, and the position grants point to the copied positions.
- Places in the app: the button "Berechtigungen" of a briefing page opens the permission dialog with the sections "Wer hat Zugriff?", "Manager", "Lesen", "Bearbeiten" and "Hochladen".

### Tasks

- The managers can do all that the owner can do, except the transfer: edit, cancel, delete, assign, complete for other citizens and undo completions.
- A change of a reward of new SILC and the undo of its completion also need `task;create;taskRewardType=NEW_SILC`.
- The audience of a task (public, personal, group, the required roles) is not part of this system. It decides who else sees and accepts the task.
- Only an open task changes its access or its owner: not completed, not cancelled, not deleted and not expired.
- A new task gets the creator as the owner.
- The notifications of an accepted and of a completed task go to the owner and the managers, not to the holders of `task;manage`.
- The filter "Verwaltet von: Mir" of the list shows the tasks of the user as the owner or through a Manage grant, without `task;manage`.
- Places in the app:
  - The form of a new task: the fieldset "Manager".
  - The page of a task, tile "Besitzer": the button "Übertragen".
  - The page of a task, tile "Manager": add and remove managers.

## Not part of this system

- The grants of the Remote Control Program (`ShareGrant`). See [Remote access layer](./remote-control-program/README.md#remote-access-layer). Only its grantee kind "Event participants" uses the event membership sets, without `event;manage`.
- The role permissions. See [Permissions](./permissions.md).
- The access of the career flows (`FlowRoleAccess`).

## Tools of the MCP server

No tool transfers an owner, and no tool changes the grants of a template or a wiki page.

| Tool | Access fields |
| - | - |
| `get_event` and the event tools that give the event like `get_event` | Read: `owner`, `managers` (citizens), `manager_role_ids`, `visibility`, `visibility_role_ids`, `can_manage`. |
| `create_event`, `update_event` | Change: `visibility`, `visibility_role_ids`. |
| `update_event_managers` | Change: add or remove `citizen_ids` and `role_ids`. |
| `get_task` and the task tools that give the task like `get_task` | Read: `owner`, `managers` (citizens), `manager_role_ids`, `can_manage`. |
| `create_task` | Change: `manager_citizen_ids`, `manager_role_ids`. |
| `list_tasks` | Filter: `managed_by`. |

## Where the code is

- [`packages/domain/src/access`](../../pnpm-monorepo/packages/domain/src/access): the configurations of the kinds (`accessItemKind.ts`), the levels, the grantees, the problems of the grants, the managers, the engine (`resolveAccess.ts`), the page tree (`wikiTreeAccess.ts`), the wiki pages (`wikiPageAccess.ts`) and the briefing pages (`briefingPageAccess.ts`).
- [`packages/domain/src/events/eventMembership.ts`](../../pnpm-monorepo/packages/domain/src/events/eventMembership.ts): the rules of the event membership sets.
- [`packages/application/src/access`](../../pnpm-monorepo/packages/application/src/access): the use cases `changeAccessGrants()`, `updateAccessManagers()` and `transferAccessOwner()`, the checks, the lock and the writes.
- The access targets of the kinds: [`eventAccessTarget.ts`](../../pnpm-monorepo/packages/application/src/events/eventAccessTarget.ts), [`eventTemplateAccessTarget.ts`](../../pnpm-monorepo/packages/application/src/eventTemplates/eventTemplateAccessTarget.ts), [`taskAccessTarget.ts`](../../pnpm-monorepo/packages/application/src/tasks/taskAccessTarget.ts).
- [`packages/application/src/events/eventMembership.ts`](../../pnpm-monorepo/packages/application/src/events/eventMembership.ts): the checks and the database filters of the sets.
- The permission dialogs: [`updateWikiPagePermissions.ts`](../../pnpm-monorepo/packages/application/src/wiki/updateWikiPagePermissions.ts), [`updateEventWikiPagePermissions.ts`](../../pnpm-monorepo/packages/application/src/wiki/updateEventWikiPagePermissions.ts).
- [`packages/application/src/notifications/recipients`](../../pnpm-monorepo/packages/application/src/notifications/recipients): the recipient rules.
- [`packages/database/prisma/models/access.prisma`](../../pnpm-monorepo/packages/database/prisma/models/access.prisma): the table `AccessGrant`, its constraints and the steps to add an item kind.
