import {
  createGameMfdDashboard,
  createGameMfdDashboardInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  isGameMfdToolVisible,
  savedDashboardOutputSchema,
  toSavedDashboardOutput,
} from "./gameMfdOutputSchema.js";

export const createGameMfdDashboardTool = defineTool({
  name: "create_game_mfd_dashboard",
  group: ToolGroup.GameMfd,
  title: "Create a Game MFD dashboard",
  description:
    "Creates a dashboard of the Game MFD with the user as the owner. At first, only the owner sees it; share it with update_game_mfd_dashboard_shares. Give either template_id or document, not both. Read get_game_mfd_catalog first: it has the templates, and all that a document can contain. A wrong document gives an error with the page, the widget and the rule of each problem, and creates nothing. To start from a dashboard that exists, use duplicate_game_mfd_dashboard.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: createGameMfdDashboardInputSchema,
  outputSchema: savedDashboardOutputSchema,
  isVisible: isGameMfdToolVisible,
  handler: async (context, actor, input) =>
    toSavedDashboardOutput(await createGameMfdDashboard(context, actor, input)),
});
