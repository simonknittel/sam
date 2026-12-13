import {
  AccessManagersAction,
  getEvent,
  idSchema,
  updateAccessManagers,
  updateAccessManagersInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import * as z from "zod";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  eventOutputSchema,
  isEventWriteToolVisible,
} from "./eventOutputSchema.js";

export const updateEventManagersTool = defineTool({
  name: "update_event_managers",
  group: ToolGroup.Events,
  title: "Update the managers of an event",
  description:
    "Adds managers to an event (event_id from list_events) that has not ended, or removes managers from it. Needs can_manage. A manager is a citizen (citizen_ids from search_citizens_and_organizations) or a role (role_ids from list_roles): all members of the role manage the event. add skips the owner and the existing managers and notifies each new citizen manager; the members of a role get no notification. remove takes the citizens and the roles from managers and manager_role_ids of get_event; when one of them is not a manager, nothing changes and the result is a conflict. The owner stays; only the SAM web app transfers it. Gives the event like get_event.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: z.object({
    event_id: idSchema,
    action: z.enum(AccessManagersAction),
    citizen_ids: updateAccessManagersInputSchema.shape.citizen_ids.describe(
      "The citizens who become managers or who lose the manager role. Managers can change the event, its participants, its managers and its lineup.",
    ),
    role_ids: updateAccessManagersInputSchema.shape.role_ids.describe(
      "The roles that become managers or that lose the manager role. The visibility stays: a role that loses the manager role sees a restricted event only when it is in visibility_role_ids of get_event.",
    ),
  }),
  outputSchema: eventOutputSchema,
  isVisible: isEventWriteToolVisible,
  handler: async (context, actor, { event_id, ...input }) => {
    await updateAccessManagers(context, actor, {
      ...input,
      item_kind: AccessItemKind.Event,
      item_id: event_id,
    });

    return getEvent(context, actor, { event_id });
  },
});
