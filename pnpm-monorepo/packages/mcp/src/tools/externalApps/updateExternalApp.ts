import {
  updateExternalApp,
  updateExternalAppInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  canManageExternalApps,
  externalAppOutputSchema,
} from "./externalAppSchemas.js";

export const updateExternalAppTool = defineTool({
  name: "update_external_app",
  group: ToolGroup.ExternalApps,
  title: "Change an external app",
  description:
    "Changes an external app (external_app_id from list_external_apps). A field that is not given stays. tags, pages and token replace their complete value. Before you change the slug, turn the iframe off or turn the token on, ask the user: old links break, nobody can open the app, or the app gets the identity and the permissions of its users. For the roles and the team, use update_external_app_access. Only the SAM web app can set the screenshot. Only with the permission to manage the external apps. Gives the app in the format of list_external_apps.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
  inputSchema: updateExternalAppInputSchema,
  outputSchema: externalAppOutputSchema,
  isVisible: canManageExternalApps,
  handler: updateExternalApp,
});
