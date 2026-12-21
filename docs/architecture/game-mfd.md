# Game MFD

The Game MFD (`/app/game-mfd`) shows the live data of the own game as the instruments of a spaceship, and sends actions to the game. A user builds dashboards from widgets, saves more than one, and shares them. It is a control UI of the [Remote Control Program](./remote-control-program/README.md), which gives the data and applies the actions.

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

1. **A dashboard contains only the configuration.** It never contains data of the game. A viewer of a shared dashboard sees the own data, and the actions go to the own game. For the live data, the server takes the citizen from the session. For an action, the page names its citizen, and the server checks the access as for each other action of the Remote Control Program.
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
    useCases["Use cases: list, read, create, save, duplicate, delete, access, watch"]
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
| Values | Each value that a widget can show: its name, its unit, its maximum and how to read it from a state. The names and units follow the official SDK. |
| Widget catalog | For each type of widget: its sizes, the states that it needs and the kind of its settings. The schema of the document, the states to watch, the editor and the MCP tools use it. |
| Document | The schema and the rules between the elements, for example no overlap. A problem names its position and tells what is allowed, thus an AI agent can correct a document. |
| Use cases | The access rules, the limits, the conflict check and the system log. The app and the MCP server call the same use cases. |
| Runtime | The one interface between the widgets and the data: the states, the time and the request of an action. The view gives the live data, the editor and the previews give sample data. |
| HUD components | The whole look. All sizes follow the size of one cell, which a widget scales. All tones of a tile follow the accent color of its widget, and the page has the default color. |
| Gauges and controls | A gauge connects a value with its look and its warning color. A control connects a state with the actions that change it, the label and the icon. |
| Widgets | The arrangement of gauges and controls for one use. A registry connects each type with its component. |

## Flow of the data

1. The view collects the states that the widgets of the dashboard need, and watches only these. The lease, the delivery and the end of the access are those of the [Remote Control Program](./remote-control-program/README.md#delivery-to-the-consumers).
2. The runtime gives each state with its age. A number shows a new value at once. A gauge moves to it in a very short time, because a movement must not delay a value (see [Data flow](./remote-control-program/data-flow.md)).
3. A press goes through the runtime to the relay, and the relay checks the access and sends the action to the runtime of the citizen. A key shows the state of the game, not the press: it waits until the next value arrives. A key that switches a known state sends the action for the wanted position, not the toggle, because the shown position can be old.
4. With old data, the panel loses its colors, the widgets show the age, and no action leaves the browser.
5. In the main menu and in a loading screen, the last values of the player and the ship are still current for the relay, but no longer correct. The runtime gives the widgets no value then, and no action leaves the browser.

The actions that destroy something (`isDestructiveGameAction()`) need a long press in the view.

### Automatic pages

A page has tabs only when it has the page switcher widget. The editor adds it to each new page.

With the automatic switching, the dashboard opens the page for the situation of the player. The most specific situation that has a page wins: the mode of the ship, then the seat, then the movement. A situation must last for one second, and a page opens only when the situation changes. Thus a page that the user opens by hand stays open. Each browser has its own switch, thus two screens can show different pages of one dashboard.

## Document

- The read is tolerant, the save is strict. A widget that this release does not know stays in the document and shows a placeholder, for example after a rollback.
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

## How to extend it

The catalogs are records over an enum or over the names of the actions. Thus the type check reports each catalog without an entry. It cannot report the steps with the mark (no type check).

### A new value

1. Make sure that the state of the Remote Control Program contains the value (see [Capabilities](./remote-control-program/README.md#capabilities)). The meaning of a value comes from the official documentation and the SDK, not from recordings alone.
2. Add the entry to `GAUGE_FIELDS` in the domain package. A new unit also needs its text in `formatGaugeNumber.ts`.
3. Add its label, and its severity when it has limits, to `GAUGE_PRESENTATIONS` in the app. Add its German name and its group for the editor to `GAUGE_FIELD_TEXTS`.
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

A new kind of settings also needs its schema in the document, its start values in `createDefaultWidget()`, its fields in the editor and its description in the MCP catalog.

### A new look, situation or template

- **Accent color or spacing**: a member of the enum, and its entry in `ACCENT_COLORS` or `TILE_MARGINS`. The database needs no migration. An accent color can give the values a tone of their own (`valueTone`): red values look like a warning.
- **Situation**: a member of the enum, its rule in `getDashboardSituation()` (no type check), and its label for the editor.
- **Template**: an entry in `DASHBOARD_TEMPLATES`, and its German texts in the app. The guide of the app shows the templates in a picture (no type check).

### A new source of data

Implement the interface `DashboardRuntime`, for example for the replay of a flight. The widgets need no change.

## Location in the repository

The paths are relative to `pnpm-monorepo/`.

| Location | Content |
| - | - |
| `packages/domain/src/gameMfd/` | The values, the widget catalog, the document, the situations and the templates |
| `packages/application/src/gameMfd/` | The use cases |
| `packages/mcp/src/tools/gameMfd/` | The MCP tools (see [MCP Server](./mcp-server.md)) |
| `apps/app/src/modules/game-mfd/` | The runtime, the HUD components, the gauges, the controls, the widgets, the view and the editor |
| `apps/app/src/modules/game-mfd/assets/hud-icons/` | The icons of the game with their license, which must stay with the files |
