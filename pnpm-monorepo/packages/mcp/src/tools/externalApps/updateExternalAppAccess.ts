import {
  updateExternalAppAccess,
  updateExternalAppAccessInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  canManageExternalApps,
  externalAppOutputSchema,
} from "./externalAppSchemas.js";

export const updateExternalAppAccessTool = defineTool({
  name: "update_external_app_access",
  group: ToolGroup.ExternalApps,
  title: "Change the access of an external app",
  description:
    "Adds or removes who can open an external app (everyone, or the members of roles) and who is in its team. To restrict an app to roles, add the roles and remove everyone. The other access stays. Access that already exists (add) or that does not exist (remove) changes nothing. Users without access see only a redacted tile of a published app. Only with the permission to manage the external apps. Gives the app in the format of list_external_apps.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
  inputSchema: updateExternalAppAccessInputSchema,
  outputSchema: externalAppOutputSchema,
  isVisible: canManageExternalApps,
  handler: updateExternalAppAccess,
});
