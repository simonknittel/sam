# Item access

Item access is one model for who can view, edit and manage the single items of several apps. For the other permission systems of SAM and their connections, see [Access](./access.md).

## Concepts

### Owner

- The owner is a grant with the level Owner. An item has at most one owner, and only a citizen can be the owner.
- The creation of the item and a transfer of the owner set the owner. A change of the grants or of the managers keeps it. Two system cases also set the owner:
  - A wiki page without an own owner that moves to the top level gets the citizen who moves it as its owner.
  - The Discord sync makes the creator of a Discord event its owner when the citizen of the creator appears in SAM and the event has no owner.
- An item without an owner gives access only through its grants and the override permission.
- A deleted citizen stays the owner of its items, but no login acts as this citizen. The holders of the override permission can transfer the owner. In a kind without an override permission, nobody can. Only the removal of the citizen from the database removes its owner grants. Then its items have no owner.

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
| Everyone | All users who can use the area of the item (see [How the systems work together](./access.md#how-the-systems-work-together)). An "everyone" grant gives only View. |
| Event group | The viewers of the event, its active participants, or the citizens on a lineup position and its sub-positions. |

### Managers

The managers of an item are the citizens and the roles of its Manage grants. All members of a manager role manage the item.

### Override permission and share permission

- An item kind can have one override permission. It gives Manage on all items of the kind. Without it, no permission and no admin mode gives access to the items: only the owner and the grants do.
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
| Events, tasks, career flows | Nobody. |

## Items managed by this system

| Item | Owner | Levels | Grantees | Override permission | Note |
| - | - | - | - | - | - |
| Event | Yes | View, Manage | Citizen, Role, Everyone | `event;manage` | An "everyone" View grant makes the event public. |
| Event template | Yes | View, Edit, Manage | Citizen, Role, Everyone | `event;manage` | The share permission is `eventTemplateShare;manage`. |
| Wiki page | Yes | View, Edit, Manage | Citizen, Role, Everyone | `wiki;manage` | A page tree. |
| Event briefing page | None | View, Edit | Event group | `event;manage` | A page tree. The managers of the event have full access to all pages. |
| Task | Yes | Manage | Citizen, Role | `task;manage` | The audience of a task is a separate system (see [Access](./access.md)). |
| Game MFD dashboard | Yes | View | Citizen, Role, Everyone | None | The grants share only the configuration (see [Game MFD](./game-mfd.md#access)). |
| Career flow | None | View, Edit | Role | `career;manage` | Only the holders of the override permission change the access. |
| External app | None | View, Edit | Citizen, Role, Everyone | `externalApp;manage` | The View grants (roles or everyone) tell who can open the app. The Edit grants (citizens) are the team, which changes only the description and the screenshot. Only the holders of the override permission change the access. |

## Open items

- **The upload table and the restricted wiki pages.** A user without `upload;manage` sees the titles, the slugs and the event ids of restricted or trashed wiki pages that hold the own image. The table must replace each usage of a page that the user cannot read with a redacted entry, with one access check per scope and not one query per row.
