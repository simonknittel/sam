import type { SkillFile } from "../../skillDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import { formatToolNames } from "../formatToolNames.js";

export const gameMfdReference: SkillFile = {
  path: "references/game-mfd.md",
  description:
    "The Game MFD: dashboards with pages, widgets and situations, group widgets for other citizens, the shares, and how to build a dashboard for a user.",
  content: `# Game MFD

The Game MFD (\`/app/game-mfd\`) shows the live data of Star Citizen on a second screen, like the display of a ship, and controls the ship with buttons. Each user with \`remoteControlProgram;use\` can use it. The desktop companion of the Remote Control Program supplies the data and applies the actions.

- **Dashboard**: a name, a spacing between the tiles and one or more pages. Only the owner changes, shares and deletes it.
- **Page**: a grid of square cells with a number of columns and rows. It always fits the screen without scrolling, thus a page with many cells has small tiles.
- **Widget**: a tile that covers one or more cells. A widget shows a state (for example the fuel), controls the ship, shows one value as a gauge, requests one action, switches the page, or shows values and actions of other citizens (group widget). It has the same content in each size: a different size only scales it. Each widget has its own accent color. The labels are the English terms of the game.
- **Situation**: what the player does, for example the pilot seat or mining. The dashboard opens the page that has the situation when it starts. A page without situations opens only by hand, with the tabs of a page switcher.
- **Destructive actions** (for example the self-destruction): their buttons always show hazard stripes and the real name of the action, and always need a long press. A setting cannot change this.
- **Shares**: citizens, roles or everyone can use and duplicate a dashboard, but not change it. A share gives only the configuration: each viewer sees the data of their own game, and in group widgets only the citizens who share their data with that viewer. The actions go to the own game, or from a group widget to the citizens who give the action to that viewer with a grant for actions.

The tools manage only the dashboards. No tool reads the live data of the game or requests an action in the game: for this, send the user to the web app.

## Group widgets

A group widget (type \`group\`) shows the same cells for each citizen of a list: values with their display, and keys for actions. Besides the viewer, it lists only the citizens who share their live data with the viewer: a valid live grant on the player status, the location or the game session. A citizen gives these grants, and the grants for actions, in the sharing popover of the web app. The sources of the list:

- **Everyone**: each citizen who shares with the viewer, sorted by the name.
- **Online**: of these, the citizens whose game sends data now.
- **Same shard**: of these, the citizens on the shard of the viewer. Both players need the game setting "Game Telemetry Debug Info".
- **Selection**: citizens that the user selects, in this order. A selected citizen without a grant for the viewer shows NO ACCESS.

An option puts the viewer first. A value without a grant shows "–". A key sends its action to the game of its citizen. For another citizen, a grant for actions must give the action to the viewer, else the key shows a lock. The option ALL adds an ALL key for each action: it sends the action to each listed citizen whose grant names it and whose game is live, also a destructive action with the long press. All citizens always fit, because more citizens make each entry smaller.

On a shared dashboard, each viewer sees only the citizens who share with that viewer. Thus tell the user that the citizens must share with each viewer. For a selection, find the ids of the citizens with \`search_citizens_and_organizations\`. Without this tool, create the widget with the source everyone, and let the user select the citizens in the editor of the web app.

## Build a dashboard

1. Read the catalog. When one of its templates fits, create the dashboard from it, and change it only if the user wants more.
2. Else select the widget types and the actions from the catalog. Never invent an id of a field or the name of an action.
3. Use approximately 12 columns and 8 rows for a page on a monitor or a tablet in landscape, and 4 columns and 8 rows for a phone in portrait.
4. Start with the default sizes. When a default size does not fit, for example on a phone, use a smaller size, but not less than the minimum size. A smaller widget has smaller texts. Keep the proportions of the default size, because the smaller side gives the scale. Put the most important widgets in the middle and the buttons together at the edge. Let no widgets overlap.
5. With more than one page, put a page switcher with the same tabs on each page, else the user cannot leave the page by hand.
6. Create the dashboard. An error lists all problems with their positions: correct all of them and send the full document again.
7. Tell the user the pages, the destructive actions and the path \`/app/game-mfd/<id>\`.

To change a dashboard, read it first and keep everything that the user did not ask to change. A dashboard of another citizen is only yours to change after you duplicate it.

Tools: ${formatToolNames(ToolGroup.GameMfd)}.
`,
};
