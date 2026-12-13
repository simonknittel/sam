# Access

The access system is one model for who can view, edit and manage the single items of several apps.

## Concepts

### Owner

- The owner is a grant with the level Owner. An item has at most one owner, and only a citizen can be the owner.
- Only the creation of the item and a transfer of the owner set the owner. A change of the grants or of the managers keeps it.
- An item without an owner gives access only through its grants and the override permission. When the citizen of the owner is deleted, the item has no owner.

### Grants

A grant gives one level on one item to one grantee.

| Level | Allows |
| - | - |
| View | See the item. |
| Edit | View, and change the content. |
| Manage | Edit, and change the settings and the access, and delete the item. |
| Owner | Manage, and transfer the owner. See [Owner](#owner). |

| Grantee | Who |
| - | - |
| Citizen | One citizen. |
| Role | All citizens with the role in their effective roles. |
| Everyone | All users who can use the area of the item, for example the holders of `event;read` for an event. An "everyone" grant gives only View. |
| Event group | The viewers of the event, its active participants, or the citizens on a lineup position and its sub-positions. |

### Managers

The managers of an item are the citizens and the roles of its Manage grants. All members of a manager role manage the item.

### Override permission and share permission

- Each item kind has one override permission. It gives Manage on all items of the kind.
- The admin mode gives the override permissions of all kinds.
- A kind can have a share permission. Then the owner and the managers also need it to change the access. The holders of the override permission do not need it. The transfer of the owner does not need it.

## Rules

### The highest level wins

- A user without the override permission has the highest level of all grants that name the user.
- Without a grant, this user has no access. The page trees add rules (see [Page trees](#page-trees)).

### Page trees

The pages of the wiki and of the briefings are trees. Their access settings add these rules:

- A page can take the readers, the editors and the owner of its parent page.
- A page gives nothing to a user who cannot read its parent page.
- The owner and the managers of a page manage all pages below it.

### Transfer of the owner

- Only the owner and the holders of the override permission can transfer the owner. The managers cannot.
- The creator of an item gets no access as the creator. After a transfer, the previous owner keeps no access as the owner.

### No access stays behind

- The owner has no other citizen grant on the item. A transfer removes the other citizen grants of the new owner.
- The removal of a manager removes only its Manage grant.
- On events, the visibility (the View grants) and the managers (the Manage grants) are separate. A removed manager keeps only its View grant from the visibility, if it has one.

### Deleted items

| Items | Who has access to a deleted item |
| - | - |
| Wiki pages, event briefing pages | The same users as before the deletion. |
| Event templates | Only the owner and the holders of the override permission. The grants take effect again after the restore. |
| Events, tasks | Nobody. |

### `event;manage` on events

`event;manage` counts as a manager of each event. But `event;manage` alone never makes its holder a recipient of the notifications of an event: the holder needs a grant or a direct relation to the event, for example as a participant.

## Items managed by this system

| Item | Owner | Levels | Grantees | Override permission | Note |
| - | - | - | - | - | - |
| Event | Yes | View, Manage | Citizen, Role, Everyone | `event;manage` | An "everyone" View grant makes the event public. |
| Event template | Yes | View, Edit, Manage | Citizen, Role, Everyone | `event;manage` | The share permission is `eventTemplateShare;manage`. |
| Wiki page | Yes | View, Edit, Manage | Citizen, Role, Everyone | `wiki;manage` | A page tree. |
| Event briefing page | None | View, Edit | Event group | `event;manage` | A page tree. The managers of the event have full access to all pages. |
| Task | Yes | Manage | Citizen, Role | `task;manage` | The audience of a task (who sees and accepts it) is not part of this system. |

## Not part of this system

- The grants of the Remote Control Program. See [Remote access layer](./remote-control-program/README.md#remote-access-layer).
- The role permissions. See [Permissions](./permissions.md).
