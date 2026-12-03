import {
  updateGamePatch,
  updateGamePatchInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  canManageGamePatches,
  gamePatchOutputSchema,
} from "./gamePatchSchemas.js";

export const updateGamePatchTool = defineTool({
  name: "update_game_patch",
  group: ToolGroup.GamePatches,
  title: "Change a game patch",
  description:
    "Changes the version, the name, the release time or the wipe mark of a patch (game_patch_id from list_game_patches). A field that is not given stays. A version that a different patch has gives a ValidationError. Only with the permission to manage the game patches. Gives the patch in the format of list_game_patches.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  inputSchema: updateGamePatchInputSchema,
  outputSchema: gamePatchOutputSchema,
  isVisible: canManageGamePatches,
  handler: updateGamePatch,
});
