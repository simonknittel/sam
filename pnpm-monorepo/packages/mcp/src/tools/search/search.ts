import {
  searchContent,
  searchContentInputSchema,
} from "@sam-monorepo/application";
import {
  AuditEventType,
  SearchContentStatus,
  SearchContentType,
  SearchMatchKind,
} from "@sam-monorepo/domain";
import * as z from "zod";
import {
  defineTool,
  READ_ONLY_TOOL_ANNOTATIONS,
} from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";

export const searchTool = defineTool({
  name: "search",
  group: ToolGroup.Search,
  title: "Search all of SAM",
  description:
    "Searches the content of all apps that the user can access: citizens, organizations, Spynet notes, wiki pages, events, event templates, tasks, roles, ship variants, career flows and Game MFD dashboards. Use it when you do not know which app has the answer. The exact hits contain the words of the query, also with a typo; when no item has all words, the last words can be missing. The hits by meaning come after them: their text fits the query without the same words (only wiki pages, events, tasks and notes). Search with a few words, in German when the content is German. New content appears after a few minutes. The pages of the briefings are not included: search them with search_wiki and event_id. status is null for a current item. path is relative to the base URL of SAM, and null when the user cannot open the page of the item.",
  annotations: READ_ONLY_TOOL_ANNOTATIONS,
  readAuditEventType: AuditEventType.CONTENT_SEARCHED,
  inputSchema: searchContentInputSchema,
  outputSchema: z.strictObject({
    hits: z.array(
      z.strictObject({
        type: z.enum(SearchContentType),
        id: z.string(),
        title: z.string(),
        path: z.string().nullable(),
        match: z.enum(SearchMatchKind),
        context: z.string().nullable(),
        date: z.string().nullable(),
        status: z.enum(SearchContentStatus).nullable(),
        preview: z.string().nullable(),
      }),
    ),
  }),
  /** Each user can find wiki pages. The handler checks each item. */
  isVisible: () => true,
  handler: searchContent,
});
