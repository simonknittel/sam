# Extend the Game MFD

For the parts and the principles, see [Game MFD](../architecture/game-mfd.md).

The catalogs are records over an enum or over the names of the actions. Thus the type check reports each catalog without an entry. It cannot report the steps with the mark (no type check).

## A new value

1. Make sure that the state of the Remote Control Program contains the value (see [Capabilities](../architecture/remote-control-program/README.md#capabilities)). The meaning of a value comes from the official documentation and the SDK, not from recordings alone.
2. Add the entry to `GAUGE_FIELDS` in the domain package. Each field of a state needs an entry, and a test reports a missing one. A new unit also needs its text in `formatGaugeNumber.ts`.
3. Add its label to `GAUGE_PRESENTATIONS` in the app, and for a text possibly a shorter form (`formatText`). A code needs its words (`codeTexts`) and a moment its format (`formatTime`), and a test reports a missing one. When it has limits, add them to `liveStatus.ts` of the module `remote-control-program`, and let `GAUGE_PRESENTATIONS` use them. Add its German name and its group for the editor to `GAUGE_FIELD_TEXTS`.
4. Give it a value in `sampleStates.ts`, else the editor shows it without data (no type check for an optional value).

The free gauge, the editor and the MCP catalog then offer the value. Each widget can use it.

## A new control

1. Add the entry to `GAME_CONTROLS` in the app: the reader of its state and its actions. The label and the icon come from the value or the action.
2. Add its id to the list of the control panel that shows it (no type check).

An action key with one of its actions then shows the state without a change.

## A new action of the game

1. Add the action to `GAME_ACTIONS` in the domain package.
2. Add its label and its icon to `GAME_ACTION_PRESENTATIONS`, and its German name for the editor to `GAME_ACTION_TEXTS`.
3. When the action destroys something, add it to `DESTRUCTIVE_GAME_ACTION_NAMES` (no type check), and its effect to `DESTRUCTIVE_ACTION_TEXTS`.
4. When an action of a new category also works on foot, add the category to `PLAYER_ACTION_CATEGORIES` (no type check).

## A new widget

1. Add the type and its entry to `DASHBOARD_WIDGETS` in the domain package.
2. Write the component from gauges, controls and HUD components. Use the helper that fits its data (`defineVehicleWidget()`, `defineVitalsWidget()`, `defineStateWidget()`), thus the component never sees a missing value. Arrange the content for the default size of the catalog, or give a different design size. Do not read the width and the height of the widget (no type check).
3. Register it in `WIDGETS` in the app, and add its description for the editor.
4. Examine it in the smallest size, in a size with other proportions, with each spacing, without data and with old data. The editor shows it with sample data, thus no game is necessary.

A new kind of settings also needs its schema in the document, its start values in `createDefaultWidget()`, its fields in the editor and its description in the MCP catalog. When the settings select the states of the widget (like the gauge and the group widget), add the rule to `getWidgetCapabilityIds()` in the document (no type check).

## A new look, situation or template

- **Accent color or spacing**: a member of the enum, and its entry in `ACCENT_COLORS` or `TILE_MARGINS`. The database needs no migration. An accent color can give the values a tone of their own (`valueTone`): red values look like a warning.
- **Situation**: a member of the enum, its rule in `getDashboardSituation()` (no type check), and its label for the editor.
- **Template**: an entry in `DASHBOARD_TEMPLATES`, and its German texts in the app. The guide of the app shows the templates in a picture (no type check).

## A new source of data

Implement the interface `DashboardRuntime`, for example for the replay of a flight. Also give the group widgets their citizens (`DashboardGroups`), else they show an error (no type check). The widgets need no change.
