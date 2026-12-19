/**
 * The Game MFD: the configurations of the dashboards with their access, and
 * the own states of the viewer. It is a consumer app of the Remote Control
 * Program and requests the actions through its use cases directly.
 */
export {
  createGameMfdDashboard,
  createGameMfdDashboardInputSchema,
  type CreateGameMfdDashboardInput,
} from "./createGameMfdDashboard.js";
export {
  deleteGameMfdDashboard,
  deleteGameMfdDashboardInputSchema,
  type DeleteGameMfdDashboardInput,
  type DeleteGameMfdDashboardOutput,
} from "./deleteGameMfdDashboard.js";
export {
  duplicateGameMfdDashboard,
  duplicateGameMfdDashboardInputSchema,
  type DuplicateGameMfdDashboardInput,
} from "./duplicateGameMfdDashboard.js";
export { GameMfdErrorMessage } from "./gameMfdErrors.js";
export {
  GameMfdDashboardRelation,
  listGameMfdDashboards,
  type GameMfdDashboardListEntry,
} from "./listGameMfdDashboards.js";
export { type CreatedGameMfdDashboard } from "./ownedGameMfdDashboards.js";
export {
  readGameMfdDashboard,
  readGameMfdDashboardInputSchema,
  type GameMfdDashboardDetails,
  type ReadGameMfdDashboardInput,
} from "./readGameMfdDashboard.js";
export {
  updateGameMfdDashboard,
  updateGameMfdDashboardInputSchema,
  type UpdateGameMfdDashboardInput,
  type UpdateGameMfdDashboardOutput,
} from "./updateGameMfdDashboard.js";
export {
  watchGameMfdStates,
  watchGameMfdStatesInputSchema,
  type WatchGameMfdStatesInput,
} from "./watchGameMfdStates.js";
