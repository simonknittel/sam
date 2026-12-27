import type { CatalogTool } from "../../toolDefinition.js";
import { createExternalAppTool } from "./createExternalApp.js";
import { deleteExternalAppTool } from "./deleteExternalApp.js";
import { listExternalAppsTool } from "./listExternalApps.js";
import { updateExternalAppTool } from "./updateExternalApp.js";
import { updateExternalAppAccessTool } from "./updateExternalAppAccess.js";

export const externalAppsTools: readonly CatalogTool[] = [
  createExternalAppTool,
  deleteExternalAppTool,
  listExternalAppsTool,
  updateExternalAppTool,
  updateExternalAppAccessTool,
];
