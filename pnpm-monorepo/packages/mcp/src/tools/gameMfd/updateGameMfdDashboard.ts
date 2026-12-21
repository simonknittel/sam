import {
  updateGameMfdDashboard,
  updateGameMfdDashboardInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  isGameMfdToolVisible,
  savedDashboardOutputSchema,
  toSavedDashboardOutput,
} from "./gameMfdOutputSchema.js";

export const updateGameMfdDashboardTool = defineTool({
  name: "update_game_mfd_dashboard",
  group: ToolGroup.GameMfd,
  title: "Update a Game MFD dashboard",
  description:
    "Changes the name, the spacing or the document of a dashboard of the Game MFD. The accent colors are in the widgets of the document. Needs can_manage. A field that is not given stays the same. The document replaces all pages and widgets: take it from get_game_mfd_dashboard, change it and send all of it, with the same ids for the pages and the widgets that stay. The dashboard is also different for the viewers of a shared dashboard. A wrong document gives an error with the page, the widget and the rule of each problem, and changes nothing. To change who sees the dashboard, use update_game_mfd_dashboard_shares.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: updateGameMfdDashboardInputSchema,
  outputSchema: savedDashboardOutputSchema,
  isVisible: isGameMfdToolVisible,
  handler: async (context, actor, input) =>
    toSavedDashboardOutput(await updateGameMfdDashboard(context, actor, input)),
});
