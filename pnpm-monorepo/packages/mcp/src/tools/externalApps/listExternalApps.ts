import {
  listExternalApps,
  listExternalAppsInputSchema,
} from "@sam-monorepo/application";
import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import {
  defineTool,
  READ_ONLY_TOOL_ANNOTATIONS,
} from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import { externalAppOutputSchema } from "./externalAppSchemas.js";

export const listExternalAppsTool = defineTool({
  name: "list_external_apps",
  group: ToolGroup.ExternalApps,
  title: "List the external apps",
  description:
    "Gives the external apps that the user can open, sorted by name: apps that other teams develop and operate outside of SAM, and that SAM shows in a frame. The managers and the team of an app also get it while it is a draft or has no iframe, and they get its settings.",
  annotations: READ_ONLY_TOOL_ANNOTATIONS,
  readAuditEventType: AuditEventType.EXTERNAL_APPS_LISTED,
  inputSchema: listExternalAppsInputSchema,
  outputSchema: z.strictObject({
    external_apps: z.array(externalAppOutputSchema),
    next_cursor: z.string().nullable(),
  }),
  isVisible: () => true,
  handler: listExternalApps,
});
