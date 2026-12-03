import type { CatalogTool } from "../../toolDefinition.js";
import { createGamePatchTool } from "./createGamePatch.js";
import { deleteGamePatchTool } from "./deleteGamePatch.js";
import { listGamePatchesTool } from "./listGamePatches.js";
import { updateGamePatchTool } from "./updateGamePatch.js";

export const gamePatchesTools: readonly CatalogTool[] = [
  createGamePatchTool,
  deleteGamePatchTool,
  listGamePatchesTool,
  updateGamePatchTool,
];
