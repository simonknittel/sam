# Access

SAM has several permission systems. Each system controls a different part of the access.

| System | What it controls | Who changes it (in the UI) | Attached to |
| - | - | - | - |
| [Role permissions](./permissions.md) | Which apps and actions a user can use. | The holders of `role;manage` change the permission strings and the inheritance of the roles in the app IAM. The holders of `otherRole;assign` and `otherRole;dismiss` change the roles of a citizen on the profile of the citizen. | The roles. A citizen gets the permissions of the own roles. |
| [Item access](./item-access.md) | Who can view, edit and manage a single item: an event, an event template, a wiki page, a briefing page, a task, a Game MFD dashboard, a career flow or an external app. | The owner, the managers and the holders of the override permission, on the pages of the item. | The item. |
| [Grants of the Remote Control Program](./remote-control-program/README.md#remote-access-layer) | Who can read the game data of a citizen. | The citizen of the data, in the sharing popover. | The citizen of the data. |
| [AI clients](./mcp-server.md#connect-a-client) | Which tools of the MCP server a connected AI client can use. | The user of the client, on the consent page and in the app KI-Agenten. | The OAuth grant of one user and one client. |
| Task audience | Who sees an open task and can accept it: the target group, the required roles and the assignees. | The creator of the task, and later its owner and its managers. | The task. |

## How the systems work together

- The override permission and the share permission of an item kind are role permissions. Item access reads them (see [Override permission and share permission](./item-access.md#override-permission-and-share-permission)).
- An "everyone" grant of item access gives access only to the users with the role permission of the area, for example `event;read` for an event.
- Admin mode gives all role permissions, thus also the override permissions of the item kinds that have one. It does not replace a grant of the Remote Control Program (decision 4 of the [Remote Control Program](./remote-control-program/README.md#decisions)). For the admin mode of an AI client, see [Tokens](./authentication-service.md#tokens).
- `event;manage` counts as a manager of each event. But `event;manage` alone never makes its holder a recipient of the notifications of an event: the holder needs a grant or a direct relation to the event, for example as a participant.
- A grant of the Remote Control Program can name roles and the members of an event. It reads the roles of the citizens and the members of the event at each access, but `event;manage` makes nobody a member.
- An AI client acts as its user: it has the role permissions and the item access of the user. Its tool settings can only remove tools.
- The owner and the managers of a task see the task also when they are not in its audience.
