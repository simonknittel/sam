import {
  listAuditEvents,
  listAuditEventsInputSchema,
} from "@sam-monorepo/application";
import {
  AuditEventType,
  redactEmailAddressesInJson,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { citizenReferenceSchema, dateTimeOutputSchema } from "../../schemas.js";
import {
  defineTool,
  READ_ONLY_TOOL_ANNOTATIONS,
} from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";

const auditEventOutputSchema = z.strictObject({
  id: z.string(),
  type: z
    .string()
    .describe("The event type, for example TASK_CREATED or SHIP_CREATED_V3."),
  created_at: dateTimeOutputSchema,
  created_by: z
    .strictObject({
      user_id: z.string(),
      name: z.string().nullable(),
      citizen: citizenReferenceSchema
        .nullable()
        .describe(
          "The citizen of the user. Null for a user without a citizen or with a deleted citizen.",
        ),
    })
    .nullable()
    .describe(
      "The user who did the action. Null for an event without a user, for example an automation run.",
    ),
  triggered_via_mcp: z
    .boolean()
    .describe(
      "True when the user did the action through the MCP server. False for all other events, for example the actions in the web app, the OAuth endpoints and the automation runs.",
    ),
  client: z
    .strictObject({
      connection_id: z.string(),
      name: z.string().describe("The client gives this name itself."),
      custom_name: z
        .string()
        .nullable()
        .describe("The name that the user gave the client."),
    })
    .nullable()
    .describe(
      "The connected client that did the action, for example an AI client. Null for the actions in the web app and for older events.",
    ),
  // See `payload` of `list_my_notifications`
  data: z
    .unknown()
    .describe(
      "The payload with the keys as the app stored them, for example the ids of the changed items. Older events store it as a JSON-encoded string. The email addresses are redacted, like the email of get_user.",
    ),
});

export const listAuditEventsTool = defineTool({
  name: "list_audit_events",
  group: ToolGroup.SystemLog,
  title: "List the audit events",
  description:
    "Gives the system log of SAM, the newest first: the audited user actions and automation runs with their type, their time, the user who did it and the payload. Filter by the types, by the users (created_by_user_ids) or their citizens (created_by_citizen_ids), by a time range, by the actions through the MCP server (triggered_via_mcp), by the connected client (connection_ids) and by the kind of access (access: write, read or all). The list hides the high-volume types, unless a type filter is set or include_high_volume is true. It hides the reads (the read tools of the MCP server and the views of the system log in the web app), unless a type filter is set or access is read or all.",
  annotations: READ_ONLY_TOOL_ANNOTATIONS,
  readAuditEventType: AuditEventType.AUDIT_EVENTS_LISTED,
  inputSchema: listAuditEventsInputSchema,
  outputSchema: z.strictObject({
    events: z.array(auditEventOutputSchema),
    next_cursor: z.string().nullable(),
  }),
  isVisible: (actor) => actor.authorize("systemLog", "read"),
  handler: async (context, actor, input) => {
    const { events, next_cursor } = await listAuditEvents(
      context,
      actor,
      input,
    );

    // The system log of the web app shows the full email addresses
    return {
      events: events.map((event) => ({
        ...event,
        data: redactEmailAddressesInJson(event.data),
      })),
      next_cursor,
    };
  },
});
