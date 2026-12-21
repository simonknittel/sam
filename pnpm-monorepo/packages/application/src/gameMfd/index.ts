/**
 * The Game MFD: the configurations of the dashboards with their access, the
 * own states of the viewer, and the candidates and the states of the group
 * widgets. It is a consumer app of the Remote Control Program and requests
 * the actions through its use cases directly.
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
  getGameMfdCatalog,
  getGameMfdCatalogInputSchema,
  type GetGameMfdCatalogOutput,
} from "./getGameMfdCatalog.js";
export {
  GameMfdDashboardRelation,
  listGameMfdDashboardPage,
  listGameMfdDashboardPageInputSchema,
  listGameMfdDashboards,
  type GameMfdDashboardListEntry,
  type GameMfdDashboardPage,
  type ListGameMfdDashboardPageInput,
} from "./listGameMfdDashboards.js";
export {
  listGameMfdGroupCandidates,
  type GameMfdGroupCandidate,
  type GameMfdGroupCandidates,
} from "./listGameMfdGroupCandidates.js";
export { type SavedGameMfdDashboard } from "./ownedGameMfdDashboards.js";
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
} from "./updateGameMfdDashboard.js";
export {
  GameMfdSharesAction,
  updateGameMfdDashboardShares,
  updateGameMfdDashboardSharesInputSchema,
  type UpdateGameMfdDashboardSharesInput,
} from "./updateGameMfdDashboardShares.js";
export {
  watchGameMfdGroupStates,
  watchGameMfdGroupStatesInputSchema,
  type WatchGameMfdGroupStatesInput,
} from "./watchGameMfdGroupStates.js";
export {
  watchGameMfdStates,
  watchGameMfdStatesInputSchema,
  type WatchGameMfdStatesInput,
} from "./watchGameMfdStates.js";
