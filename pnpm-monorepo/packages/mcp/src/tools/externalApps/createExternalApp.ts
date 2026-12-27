import {
  createExternalApp,
  createExternalAppInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  canManageExternalApps,
  externalAppOutputSchema,
} from "./externalAppSchemas.js";

export const createExternalAppTool = defineTool({
  name: "create_external_app",
  group: ToolGroup.ExternalApps,
  title: "Create an external app",
  description:
    "Adds an external app. It is a draft, unless is_published is true. Everyone can open a published app with an iframe; restrict it to roles and set its team with update_external_app_access. A name or a slug that a different external app has gives a ValidationError. Only the SAM web app can set the screenshot. Only with the permission to manage the external apps. Gives the new app in the format of list_external_apps.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: createExternalAppInputSchema,
  outputSchema: externalAppOutputSchema,
  isVisible: canManageExternalApps,
  handler: createExternalApp,
});
