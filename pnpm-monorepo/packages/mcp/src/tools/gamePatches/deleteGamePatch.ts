import {
  deleteGamePatch,
  deleteGamePatchInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  canManageGamePatches,
  gamePatchOutputSchema,
} from "./gamePatchSchemas.js";

export const deleteGamePatchTool = defineTool({
  name: "delete_game_patch",
  group: ToolGroup.GamePatches,
  title: "Delete a game patch",
  description:
    "Deletes a patch permanently (game_patch_id from list_game_patches). The statistics dashboard, the aUEC Wallet and the calendar then do not show it. The patch cannot be restored. Only with the permission to manage the game patches. Gives the deleted patch in the format of list_game_patches.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: deleteGamePatchInputSchema,
  outputSchema: gamePatchOutputSchema,
  isVisible: canManageGamePatches,
  handler: deleteGamePatch,
});
