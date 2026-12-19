import type { CatalogTool } from "../../toolDefinition.js";
import { createGameMfdDashboardTool } from "./createGameMfdDashboard.js";
import { deleteGameMfdDashboardTool } from "./deleteGameMfdDashboard.js";
import { duplicateGameMfdDashboardTool } from "./duplicateGameMfdDashboard.js";
import { getGameMfdCatalogTool } from "./getGameMfdCatalog.js";
import { getGameMfdDashboardTool } from "./getGameMfdDashboard.js";
import { listGameMfdDashboardsTool } from "./listGameMfdDashboards.js";
import { updateGameMfdDashboardTool } from "./updateGameMfdDashboard.js";
import { updateGameMfdDashboardSharesTool } from "./updateGameMfdDashboardShares.js";

export const gameMfdTools: readonly CatalogTool[] = [
  createGameMfdDashboardTool,
  deleteGameMfdDashboardTool,
  duplicateGameMfdDashboardTool,
  getGameMfdCatalogTool,
  getGameMfdDashboardTool,
  listGameMfdDashboardsTool,
  updateGameMfdDashboardTool,
  updateGameMfdDashboardSharesTool,
];
