# Game MFD

The Game MFD (`/app/game-mfd`) shows the live data of the own game as the instruments of a spaceship, and sends actions to the game. Its group widgets also show the live data of other citizens who share it with the viewer, and send actions to their games. A user builds dashboards from widgets, saves more than one, and shares them. It is a control UI of the [Remote Control Program](./remote-control-program/README.md), which gives the data and applies the actions.

To add a value, a control or a widget, see [Extend the Game MFD](../development/extending-game-mfd.md).

## Terms

| Term | Meaning |
| - | - |
| Dashboard | A name, a spacing between the widgets and one or more pages. The unit that a user saves, shares and duplicates. |
| Page | A grid of square cells with widgets. The grid scales to the screen, thus a page never scrolls. |
| Widget | One instrument or key on a page. It covers one or more cells and has its own accent color. |
| Design size | The size in cells for which a widget arranges its content. |
| Document | The pages of a dashboard with all their widgets, as one JSON value with a version. |
| Situation | What the player does, for example the pilot seat or on foot. A page can open automatically for it. |

## Principles

1. **A dashboard contains only the configuration.** It never contains data of the game. Each viewer sees the own data, and in the group widgets only the data that other citizens share with this viewer. Thus two viewers of a shared dashboard can see different citizens. The actions go to the own game, or to the game of a citizen whose grant for actions names the action. For the own data, the server takes the citizen from the session. For the data of other citizens and for an action, the page names the citizen, and the server checks the grants as for each other consumer of the Remote Control Program.
2. **One definition for each thing.** Values, controls, actions and types of widgets are entries of catalogs. Each catalog is a record over an enum, thus the type check finds a missing entry.
3. **A widget only arranges.** It does not read the live data, send a request, or handle a missing or old value. The shared parts do this for all widgets.
4. **A widget looks the same in each size.** It has one arrangement with all its content, for its design size. A different size only scales it (`HudScale`). With other proportions, the smaller side gives the scale, and the content gets the space that is left. Only the page switcher has two directions.
5. **Stored values are immutable data.** The type of a widget, the id of a value, the accent color, the spacing and the situation are in the stored documents. Never change or reuse such a value.

## Layers

```mermaid
flowchart TB
  subgraph domain ["packages/domain (src/gameMfd)"]
    values["Values: name, unit, limits, reader"]
    catalog["Widget catalog: sizes, states, settings"]
    document["Document: schema and rules"]
    templates["Templates"]
  end

  subgraph application ["packages/application (src/gameMfd)"]
    useCases["Use cases: list, read, create, save, duplicate, delete, access"]
  end

  subgraph app ["apps/app (modules/game-mfd)"]
    runtime["Runtime: live data or sample data"]
    hud["HUD components: panel, tile, key, bar, ring, number"]
    gauges["Gauges: one value with its look"]
    controls["Controls: one state with its actions"]
    widgets["Widgets"]
    view["View"]
    editor["Editor"]
  end

  mcp["packages/mcp: tools for AI agents"]

  values --> catalog --> document --> templates
  document --> useCases
  useCases --> mcp
  useCases --> view & editor
  values --> gauges
  hud --> gauges & controls --> widgets
  runtime --> gauges & controls
  widgets --> view & editor
```

| Part | Responsibility |
| - | - |
| Values | Each value that a widget can show: its name, its path in the state, its unit, its maximum and how to read it from a state. The names and units follow the official SDK. |
| Widget catalog | For each type of widget: its sizes, the states that it needs and the kind of its settings. The schema of the document, the states to watch, the editor and the MCP tools use it. |
| Document | The schema and the rules between the elements, for example no overlap. A problem names its position and tells what is allowed, thus an AI agent can correct a document. |
| Use cases | The access rules, the limits, the conflict check and the system log. The app and the MCP server call the same use cases. |
| Runtime | The one interface between the widgets and the data: the states, the time and the request of an action. The view gives the live data, the editor and the previews give sample data. |
| HUD components | The whole look. All sizes follow the size of one cell, which a widget scales. All tones of a tile follow the accent color of its widget, and the page has the default color. |
| Gauges and controls | A gauge connects a value with its look and its warning color. A control connects a state with the actions that change it, the label and the icon. |
| Widgets | The arrangement of gauges and controls for one use. A registry connects each type with its component. |

## Flow of the data

1. The view collects the states that the widgets of the dashboard need, and watches only these states of the own citizen. The group widgets watch other citizens (see [Group widget](#group-widget)). The lease, the delivery and the end of the access are those of the [Remote Control Program](./remote-control-program/README.md#delivery-to-the-consumers).
2. The runtime gives each state with its age. A number shows a new value at once. A gauge moves to it in a very short time, because a movement must not delay a value (see [Data flow](./remote-control-program/data-flow.md)).
3. A press goes through the runtime to the relay, and the relay checks the access and sends the action to the runtime of the citizen. A key shows the state of the game, not the press: it waits until the next value arrives. A key that switches a known state sends the action for the wanted position, not the toggle, because the shown position can be old.
4. The rule for old data applies to each citizen alone: no action to a citizen with old data leaves the browser. With old own data, the tiles lose their colors and the widgets show the age. While no live data of the own game arrives, a banner in the center of the dashboard tells the reason. It covers the widgets behind it, thus the user can close it. It comes back when the state of the connection changes. The group widgets do not change with old own data: the slot of each citizen shows the state of this citizen, and loses its colors with old data.
5. In the main menu and in a loading screen, the last values of the player and the ship are still current for the relay, but no longer correct. The runtime of the citizen gives the widgets no value then, and no action to this citizen leaves the browser.

The actions that destroy something need a long press in the view.

### Automatic pages

A page has tabs only when it has the page switcher widget. The editor adds it to each new page.

With the automatic switching, the dashboard opens the page for the situation of the player. The most specific situation that has a page wins: the mode of the ship, then the seat, then the movement. A situation must last for one second, and a page opens only when the situation changes. Thus a page that the user opens by hand stays open. Each browser has its own switch, thus two screens can show different pages of one dashboard.

## Group widget

The group widget shows the same cells for each citizen of a list. A gauge cell shows a value, and an action cell sends an action. [Decision 76](./remote-control-program/README.md#decisions) of the Remote Control Program gives the rules for the traffic.

- **Sources:** each citizen who shares with the viewer, only the online citizens, only the citizens on the shard of the viewer, or a selection. An option adds the viewer. The stored states tell who is online and who is on the shard of the viewer.
- **No access:** a selected citizen without a valid live grant for the viewer shows NO ACCESS. A value without a grant shows like a value that the game does not give. A key without a grant for its action shows a lock and sends nothing.
- **Watch:** a second consumer client watches only the shown citizens of the open page.
- **Runtime of each citizen:** each citizen gets a runtime with the interface of the own runtime. Thus the gauges and the action keys work in a cell without a change, and old data, the main menu and the refused actions apply to each citizen alone.
- **Scaling:** each citizen gets an equal slot, and all citizens always fit. A resize or more citizens can change the arrangement and the size of the slots, but not the layout.
- **ALL:** an option adds an entry with a key for each action cell. A press sends one request to each citizen for whom a single key of the action works. A key that toggles a known state sends one position to all targets: off when all targets have it on, else on. A citizen with an unknown position is not a target of this key, because its toggle is a guess.

## Document

- The read is tolerant, the save is strict. A widget that this release does not know stays in the document and shows a placeholder, for example after a rollback.
- A save checks that each new selected citizen of a group widget exists. A citizen of the previous document stays allowed, also after the deletion of the account. The read leaves out the deleted citizens.
- A save sends the time of the last change that the editor read. When the dashboard changed in the meantime, the save fails, and the editor keeps its changes.
- A template is only a document. A change of a template does not change the dashboards that users made from it.
- A change that the schema cannot read needs a new version of the document and a migration of the stored documents.

## Access

The Game MFD has no permission for its use: each citizen who can use the Remote Control Program can use it. The dashboards use the [item access](./item-access.md): the owner changes and shares a dashboard, the others use and duplicate it. No permission gives access to the dashboards of others, also not the admin mode.

## Known limits

- A save or a change of the access can still succeed when it runs at the same time as a transfer of the owner.
- A key with a label of the owner shows the name of its action only on hover, thus not on a touch screen. A key with a long press always shows the label of the action.
- The button that ends the fullscreen covers the top right corner for 3 seconds. On a phone, this can be the key AUTO of the page switcher.
- In the editor, a swipe that starts on a widget does not scroll the page, because it moves the widget.
- The MCP catalog gives an action only with the name of the game, and a template without its widgets.
- The group widgets know only the citizens of the friend list of the viewer, which has a maximum (`MAXIMUM_WATCHED_OWNERS`). The citizens above it show NO ACCESS or are missing.

## Location in the repository

The paths are relative to `pnpm-monorepo/`.

| Location | Content |
| - | - |
| `packages/domain/src/gameMfd/` | The values, the widget catalog, the document, the situations and the templates |
| `packages/application/src/gameMfd/` | The use cases |
| `packages/mcp/src/tools/gameMfd/` | The MCP tools (see [MCP Server](./mcp-server.md)) |
| `apps/app/src/modules/game-mfd/` | The runtime, the HUD components, the gauges, the controls, the widgets, the view and the editor |
| `apps/app/src/modules/game-mfd/assets/hud-icons/` | The icons of the game with their license, which must stay with the files |
