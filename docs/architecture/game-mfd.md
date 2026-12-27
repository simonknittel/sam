# Game MFD

The Game MFD (`/app/game-mfd`) shows the live data of the own game as the instruments of a spaceship, and sends actions to the game. Its group widgets also show the live data of other citizens who share it with the viewer, and send actions to their games. A user builds dashboards from widgets, saves more than one, and shares them. It is a control UI of the [Remote Control Program](./remote-control-program/README.md), which gives the data and applies the actions.

This document tells how the parts of the system work together, and how to extend it. The details are in the comments of the code.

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
| Values | Each value that a widget can show (a number, a flag, a warning lamp, a text, a word for a code of the game, or a moment): its name, its path in the state, its unit, its maximum and how to read it from a state. The editor shows the path below the German name. The names and units follow the official SDK. |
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

The actions that destroy something (`isDestructiveGameAction()`) need a long press in the view.

### Automatic pages

A page has tabs only when it has the page switcher widget. The editor adds it to each new page.

With the automatic switching, the dashboard opens the page for the situation of the player. The most specific situation that has a page wins: the mode of the ship, then the seat, then the movement. A situation must last for one second, and a page opens only when the situation changes. Thus a page that the user opens by hand stays open. Each browser has its own switch, thus two screens can show different pages of one dashboard.

## Group widget

The group widget shows the same cells for each citizen of a list. A gauge cell shows a value, and an action cell sends an action. [Decision 76](./remote-control-program/README.md#decisions) of the Remote Control Program gives the rules for the access and the traffic.

- **Sources:** each citizen who shares with the viewer, only the online citizens, only the citizens on the shard of the viewer, or a selection. An option adds the viewer as the first citizen. The sources other than the selection sort by the name, and the selection keeps its order. A widget lists a maximum of `MAXIMUM_DASHBOARD_GROUP_ENTRIES` citizens, the viewer included. One function gives the citizens of a widget for the view and for the editor (`listGroupEntries()`).
- **Candidates:** the server gives the citizens who share with the viewer (`listGameMfdGroupCandidates()`). The stored states tell who is online and who is on the shard of the viewer. The view reads the list again at an interval. Without a known own shard, the source "same shard" shows NO SHARD.
- **No access:** a selected citizen without a valid live grant for the viewer shows NO ACCESS. A value without a grant shows like a value that the game does not give. A key without a grant for its action shows a lock and sends nothing.
- **Watch:** a second consumer client watches only the shown citizens of the open page. The own watch also has the states of the group cells, because a list can contain the viewer.
- **Runtime of each citizen:** the view gives each group widget its citizens (`DashboardGroups`), and each citizen gets a runtime with the interface of the own runtime (`createCitizenRuntime()`). The editor and the previews give sample citizens. Thus the gauges and the action keys work in a cell without a change, and old data, the main menu and the refused actions apply to each citizen alone (see [Flow of the data](#flow-of-the-data)). The viewer in a list uses the own runtime.
- **Scaling:** the design size depends only on the layout: rows, cards, columns or tiles. Each citizen and the ALL entry get an equal slot. The grid of the cards and the tiles has the number of columns and rows that gives the largest slots in the proportions of the widget. Of grids with nearly the same slot size, the grid with the slot proportions nearest to the design of the slot wins. It uses the size of the widget in the document. Thus a resize of the widget can change the arrangement of the slots, but not the layout. The content of a slot scales to the slot like a widget to its tile: the smaller side gives the scale. Thus more citizens make each slot smaller, but do not change the layout, and all citizens always fit.
- **ALL:** an option adds an ALL entry with a key for each action cell. The targets of a key are the listed citizens for whom a single key of the action works: a grant names the action, the game of the citizen is live, and the state of the citizen does not show that a vehicle action has no vehicle. A press sends one request to each target. A key that toggles a known state sends one position to all targets: off when all targets have it on, else on. For this key, a citizen with an unknown position is not a target, because its toggle is a guess. A target with the wanted position gets no request. The key is lit when all targets with a known position have the position of its action. The key shows the number of the targets and of the listed citizens. One message tells how many requests did not succeed. A destructive action also needs the long press there.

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
- The group widgets know only the citizens of the friend list of the viewer: a maximum of `MAXIMUM_WATCHED_OWNERS` minus one, sorted by the handle. With more citizens who share with the viewer, the sources "online" and "same shard" do not find the others, and a selected citizen after them shows NO ACCESS.

## How to extend it

The catalogs are records over an enum or over the names of the actions. Thus the type check reports each catalog without an entry. It cannot report the steps with the mark (no type check).

### A new value

1. Make sure that the state of the Remote Control Program contains the value (see [Capabilities](./remote-control-program/README.md#capabilities)). The meaning of a value comes from the official documentation and the SDK, not from recordings alone.
2. Add the entry to `GAUGE_FIELDS` in the domain package. Each field of a state needs an entry, and a test reports a missing one. A new unit also needs its text in `formatGaugeNumber.ts`.
3. Add its label to `GAUGE_PRESENTATIONS` in the app, and for a text possibly a shorter form (`formatText`). A code needs its words (`codeTexts`) and a moment its format (`formatTime`), and a test reports a missing one. When it has limits, add them to `liveStatus.ts` of the module `remote-control-program`, and let `GAUGE_PRESENTATIONS` use them. Add its German name and its group for the editor to `GAUGE_FIELD_TEXTS`.
4. Give it a value in `sampleStates.ts`, else the editor shows it without data (no type check for an optional value).

The free gauge, the editor and the MCP catalog then offer the value. Each widget can use it.

### A new control

1. Add the entry to `GAME_CONTROLS` in the app: the reader of its state and its actions. The label and the icon come from the value or the action.
2. Add its id to the list of the control panel that shows it (no type check).

An action key with one of its actions then shows the state without a change.

### A new action of the game

1. Add the action to `GAME_ACTIONS` in the domain package.
2. Add its label and its icon to `GAME_ACTION_PRESENTATIONS`, and its German name for the editor to `GAME_ACTION_TEXTS`.
3. When the action destroys something, add it to `DESTRUCTIVE_GAME_ACTION_NAMES` (no type check), and its effect to `DESTRUCTIVE_ACTION_TEXTS`.
4. When an action of a new category also works on foot, add the category to `PLAYER_ACTION_CATEGORIES` (no type check).

### A new widget

1. Add the type and its entry to `DASHBOARD_WIDGETS` in the domain package.
2. Write the component from gauges, controls and HUD components. Use the helper that fits its data (`defineVehicleWidget()`, `defineVitalsWidget()`, `defineStateWidget()`), thus the component never sees a missing value. Arrange the content for the default size of the catalog, or give a different design size. Do not read the width and the height of the widget (no type check).
3. Register it in `WIDGETS` in the app, and add its description for the editor.
4. Examine it in the smallest size, in a size with other proportions, with each spacing, without data and with old data. The editor shows it with sample data, thus no game is necessary.

A new kind of settings also needs its schema in the document, its start values in `createDefaultWidget()`, its fields in the editor and its description in the MCP catalog. When the settings select the states of the widget (like the gauge and the group widget), add the rule to `getWidgetCapabilityIds()` in the document (no type check).

### A new look, situation or template

- **Accent color or spacing**: a member of the enum, and its entry in `ACCENT_COLORS` or `TILE_MARGINS`. The database needs no migration. An accent color can give the values a tone of their own (`valueTone`): red values look like a warning.
- **Situation**: a member of the enum, its rule in `getDashboardSituation()` (no type check), and its label for the editor.
- **Template**: an entry in `DASHBOARD_TEMPLATES`, and its German texts in the app. The guide of the app shows the templates in a picture (no type check).

### A new source of data

Implement the interface `DashboardRuntime`, for example for the replay of a flight. Also give the group widgets their citizens (`DashboardGroups`), else they show an error (no type check). The widgets need no change.

## Location in the repository

The paths are relative to `pnpm-monorepo/`.

| Location | Content |
| - | - |
| `packages/domain/src/gameMfd/` | The values, the widget catalog, the document, the situations and the templates |
| `packages/application/src/gameMfd/` | The use cases |
| `packages/mcp/src/tools/gameMfd/` | The MCP tools (see [MCP Server](./mcp-server.md)) |
| `apps/app/src/modules/game-mfd/` | The runtime, the HUD components, the gauges, the controls, the widgets, the view and the editor |
| `apps/app/src/modules/game-mfd/assets/hud-icons/` | The icons of the game with their license, which must stay with the files |
