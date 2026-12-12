import {
  listGamePatches,
  listGamePatchesInputSchema,
} from "@sam-monorepo/application";
import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import {
  defineTool,
  READ_ONLY_TOOL_ANNOTATIONS,
} from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import { gamePatchOutputSchema } from "./gamePatchSchemas.js";

export const listGamePatchesTool = defineTool({
  name: "list_game_patches",
  group: ToolGroup.GamePatches,
  title: "List the game patches",
  description:
    "Gives the releases of the patches of Star Citizen on the LIVE servers that SAM knows, the oldest release first: the version, the name, the release time and whether the patch was a wipe. The statistics dashboard, the aUEC Wallet and the calendar show them.",
  annotations: READ_ONLY_TOOL_ANNOTATIONS,
  readAuditEventType: AuditEventType.GAME_PATCHES_LISTED,
  inputSchema: listGamePatchesInputSchema,
  outputSchema: z.strictObject({
    patches: z.array(gamePatchOutputSchema),
    next_cursor: z.string().nullable(),
  }),
  isVisible: () => true,
  handler: listGamePatches,
});
