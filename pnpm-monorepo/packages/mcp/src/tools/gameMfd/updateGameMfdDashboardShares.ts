import {
  readGameMfdDashboard,
  updateGameMfdDashboardShares,
  updateGameMfdDashboardSharesInputSchema,
} from "@sam-monorepo/application";
import * as z from "zod";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  dashboardSharesOutputSchema,
  isGameMfdToolVisible,
  toDashboardSharesOutput,
} from "./gameMfdOutputSchema.js";

export const updateGameMfdDashboardSharesTool = defineTool({
  name: "update_game_mfd_dashboard_shares",
  group: ToolGroup.GameMfd,
  title: "Update the shares of a Game MFD dashboard",
  description:
    "Shares a dashboard of the Game MFD with citizens, roles or everyone (add), or ends these shares (remove). Needs can_manage. The other shares stay. A viewer can use and duplicate the dashboard, but not change it. Each viewer sees the data of their own game, and in group widgets only the citizens who share their data with that viewer. The actions go to the own game, or from a group widget to the citizens who give the action to that viewer with a grant for actions. A share that already exists (add) or that does not exist (remove) changes nothing. The owner stays; only the SAM web app transfers it. Gives all shares after the change.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
  inputSchema: updateGameMfdDashboardSharesInputSchema,
  outputSchema: z.strictObject({
    dashboard_id: z.string(),
    shares: dashboardSharesOutputSchema,
  }),
  isVisible: isGameMfdToolVisible,
  handler: async (context, actor, input) => {
    await updateGameMfdDashboardShares(context, actor, input);
    const dashboard = await readGameMfdDashboard(context, actor, {
      dashboard_id: input.dashboard_id,
    });

    return {
      dashboard_id: dashboard.id,
      shares: toDashboardSharesOutput(dashboard),
    };
  },
});
