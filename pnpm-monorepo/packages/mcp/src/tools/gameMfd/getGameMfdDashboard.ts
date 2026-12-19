import {
  readGameMfdDashboard,
  readGameMfdDashboardInputSchema,
} from "@sam-monorepo/application";
import {
  AuditEventType,
  DashboardAccentColor,
  dashboardDocumentSchema,
  DashboardSpacing,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { citizenReferenceSchema, dateTimeOutputSchema } from "../../schemas.js";
import {
  defineTool,
  READ_ONLY_TOOL_ANNOTATIONS,
} from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  dashboardSharesOutputSchema,
  isGameMfdToolVisible,
  toDashboardSharesOutput,
} from "./gameMfdOutputSchema.js";

export const getGameMfdDashboardTool = defineTool({
  name: "get_game_mfd_dashboard",
  group: ToolGroup.GameMfd,
  title: "Get a Game MFD dashboard",
  description:
    "Gives one dashboard of the Game MFD (dashboard_id from list_game_mfd_dashboards): its look, its document with all pages and widgets, its owner and its shares. It contains no data of the game: each viewer sees the data of their own game in the web app. get_game_mfd_catalog explains the widgets and their settings.",
  annotations: READ_ONLY_TOOL_ANNOTATIONS,
  readAuditEventType: AuditEventType.GAME_MFD_DASHBOARD_READ,
  inputSchema: readGameMfdDashboardInputSchema,
  outputSchema: z.strictObject({
    id: z.string(),
    name: z.string(),
    accent_color: z.enum(DashboardAccentColor),
    spacing: z.enum(DashboardSpacing),
    document: dashboardDocumentSchema,
    owner: citizenReferenceSchema.nullable(),
    shares: dashboardSharesOutputSchema,
    can_manage: z
      .boolean()
      .describe(
        "Whether the user can change, share and delete it. Without it, the user can use and duplicate it.",
      ),
    updated_at: dateTimeOutputSchema.describe(
      "The expected_updated_at of update_game_mfd_dashboard.",
    ),
  }),
  isVisible: isGameMfdToolVisible,
  handler: async (context, actor, input) => {
    const dashboard = await readGameMfdDashboard(context, actor, input);

    return {
      id: dashboard.id,
      name: dashboard.name,
      accent_color: dashboard.accentColor,
      spacing: dashboard.spacing,
      document: dashboard.document,
      owner: dashboard.owner,
      shares: toDashboardSharesOutput(dashboard),
      can_manage: dashboard.permissions.canManage,
      updated_at: dashboard.updatedAt.toISOString(),
    };
  },
});
