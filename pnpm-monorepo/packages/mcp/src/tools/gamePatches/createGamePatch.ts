import {
  createGamePatch,
  createGamePatchInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  canManageGamePatches,
  gamePatchOutputSchema,
} from "./gamePatchSchemas.js";

export const createGamePatchTool = defineTool({
  name: "create_game_patch",
  group: ToolGroup.GamePatches,
  title: "Create a game patch",
  description:
    "Adds the release of a patch of Star Citizen on the LIVE servers. A version that a different patch has gives a ValidationError. Only with the permission to manage the game patches. Gives the new patch in the format of list_game_patches.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: createGamePatchInputSchema,
  outputSchema: gamePatchOutputSchema,
  isVisible: canManageGamePatches,
  handler: createGamePatch,
});
