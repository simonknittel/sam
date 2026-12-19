import {
  duplicateGameMfdDashboard,
  duplicateGameMfdDashboardInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  isGameMfdToolVisible,
  savedDashboardOutputSchema,
  toSavedDashboardOutput,
} from "./gameMfdOutputSchema.js";

export const duplicateGameMfdDashboardTool = defineTool({
  name: "duplicate_game_mfd_dashboard",
  group: ToolGroup.GameMfd,
  title: "Duplicate a Game MFD dashboard",
  description:
    "Copies a dashboard of the Game MFD that the user can see (source_dashboard_id from list_game_mfd_dashboards), with all its pages and its look. The user is the owner of the copy, and the copy has no shares. Use it to change a dashboard that another citizen shared.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: duplicateGameMfdDashboardInputSchema,
  outputSchema: savedDashboardOutputSchema,
  isVisible: isGameMfdToolVisible,
  handler: async (context, actor, input) =>
    toSavedDashboardOutput(
      await duplicateGameMfdDashboard(context, actor, input),
    ),
});
