import {
  deleteExternalApp,
  deleteExternalAppInputSchema,
} from "@sam-monorepo/application";
import * as z from "zod";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import { canManageExternalApps } from "./externalAppSchemas.js";

export const deleteExternalAppTool = defineTool({
  name: "delete_external_app",
  group: ToolGroup.ExternalApps,
  title: "Delete an external app",
  description:
    "Deletes an external app permanently (external_app_id from list_external_apps), with its settings, its access and the favorites of the users. Nobody can restore it. To only hide an app, set is_published to false with update_external_app. Only with the permission to manage the external apps. Gives the id and the name of the deleted app.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: deleteExternalAppInputSchema,
  outputSchema: z.strictObject({ id: z.string(), name: z.string() }),
  isVisible: canManageExternalApps,
  handler: deleteExternalApp,
});
