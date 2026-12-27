import {
  searchCitizensAndOrganizations,
  searchCitizensAndOrganizationsInputSchema,
} from "@sam-monorepo/application";
import { AuditEventType, SearchContentType } from "@sam-monorepo/domain";
import * as z from "zod";
import {
  defineTool,
  READ_ONLY_TOOL_ANNOTATIONS,
} from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";

export const searchCitizensAndOrganizationsTool = defineTool({
  name: "search_citizens_and_organizations",
  group: ToolGroup.Spynet,
  title: "Search citizens and organizations",
  description:
    "Searches the citizens (by handle, community moniker, citizen record and Spectrum ID, and by Discord ID and TeamSpeak ID if the user can read them) and the organizations (by name and Spectrum ID) of the Spynet, with the best matches first. It also finds a citizen by an earlier value, for example an old handle, but the result shows only the current handle. Use it to find the id of a citizen or an organization: give the id, not the handle, to the other tools. A handle is only display text.",
  annotations: READ_ONLY_TOOL_ANNOTATIONS,
  readAuditEventType: AuditEventType.CITIZENS_AND_ORGANIZATIONS_SEARCHED,
  inputSchema: searchCitizensAndOrganizationsInputSchema,
  outputSchema: z.strictObject({
    hits: z.array(
      z.discriminatedUnion("type", [
        z.strictObject({
          type: z.literal(SearchContentType.Citizen),
          id: z.string(),
          handle: z.string().nullable(),
          community_moniker: z.string().nullable(),
          citizen_record: z.string().nullable(),
          spectrum_id: z.string().nullable(),
        }),
        z.strictObject({
          type: z.literal(SearchContentType.Organization),
          id: z.string(),
          name: z.string(),
          spectrum_id: z.string(),
        }),
      ]),
    ),
  }),
  isVisible: (actor) =>
    actor.authorize("citizen", "read") ||
    actor.authorize("organization", "read"),
  handler: searchCitizensAndOrganizations,
});
