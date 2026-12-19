import {
  deleteGameMfdDashboard,
  deleteGameMfdDashboardInputSchema,
} from "@sam-monorepo/application";
import * as z from "zod";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import { isGameMfdToolVisible } from "./gameMfdOutputSchema.js";

export const deleteGameMfdDashboardTool = defineTool({
  name: "delete_game_mfd_dashboard",
  group: ToolGroup.GameMfd,
  title: "Delete a Game MFD dashboard",
  description:
    "Deletes a dashboard of the Game MFD (dashboard_id from list_game_mfd_dashboards) with all its pages, also for the citizens who see it through a share. Needs can_manage. Nobody can restore it. Gives the id of the deleted dashboard.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: deleteGameMfdDashboardInputSchema,
  outputSchema: z.strictObject({ dashboard_id: z.string() }),
  isVisible: isGameMfdToolVisible,
  handler: deleteGameMfdDashboard,
});
