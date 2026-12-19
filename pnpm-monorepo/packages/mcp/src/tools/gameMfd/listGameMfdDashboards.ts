import {
  GameMfdDashboardRelation,
  listGameMfdDashboardPage,
  listGameMfdDashboardPageInputSchema,
} from "@sam-monorepo/application";
import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import { citizenReferenceSchema, dateTimeOutputSchema } from "../../schemas.js";
import {
  defineTool,
  READ_ONLY_TOOL_ANNOTATIONS,
} from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import { isGameMfdToolVisible } from "./gameMfdOutputSchema.js";

export const listGameMfdDashboardsTool = defineTool({
  name: "list_game_mfd_dashboards",
  group: ToolGroup.GameMfd,
  title: "List the Game MFD dashboards",
  description:
    "Gives the dashboards of the Game MFD that the user can see, sorted by the name: the own dashboards, the dashboards that others shared, and with gameMfd;manage all dashboards. The id is the dashboard_id of the other Game MFD tools. Use get_game_mfd_dashboard for the pages and the widgets.",
  annotations: READ_ONLY_TOOL_ANNOTATIONS,
  readAuditEventType: AuditEventType.GAME_MFD_DASHBOARDS_LISTED,
  inputSchema: listGameMfdDashboardPageInputSchema,
  outputSchema: z.strictObject({
    dashboards: z.array(
      z.strictObject({
        id: z.string(),
        name: z.string(),
        relation: z
          .enum(GameMfdDashboardRelation)
          .describe(
            "own: the user is the owner. shared: a share gives the user access. managed: the user sees it only with gameMfd;manage.",
          ),
        owner: citizenReferenceSchema.nullable(),
        is_shared: z
          .boolean()
          .describe("True when citizens, roles or everyone see it."),
        can_manage: z
          .boolean()
          .describe("Whether the user can change, share and delete it."),
        updated_at: dateTimeOutputSchema,
      }),
    ),
    next_cursor: z.string().nullable(),
  }),
  isVisible: isGameMfdToolVisible,
  handler: async (context, actor, input) => {
    const { dashboards, nextCursor } = await listGameMfdDashboardPage(
      context,
      actor,
      input,
    );

    return {
      dashboards: dashboards.map(
        ({ id, name, relation, owner, isShared, permissions, updatedAt }) => ({
          id,
          name,
          relation,
          owner,
          is_shared: isShared,
          can_manage: permissions.canManage,
          updated_at: updatedAt.toISOString(),
        }),
      ),
      next_cursor: nextCursor,
    };
  },
});
