import {
  GAME_ACTIONS,
  type GameActionCategory,
  type GameActionName,
} from "@sam-monorepo/domain";
import type { PlayerStatusState } from "../runtime/usePlayerStatusState";

/** These actions also work on foot */
const PLAYER_ACTION_CATEGORIES: ReadonlySet<GameActionCategory> = new Set([
  "player",
  "player_choice",
  "player_emotes",
  "player_input_optical_tracking",
]);

const VEHICLE_ACTION_NAMES: ReadonlySet<string> = new Set(
  GAME_ACTIONS.filter(
    ({ category }) => !PLAYER_ACTION_CATEGORIES.has(category),
  ).map(({ name }) => name),
);

/** An action of a vehicle without a vehicle. Without a state, the game decides. */
export const isActionInactive = (
  actionName: GameActionName,
  state: PlayerStatusState | null,
) =>
  state !== null &&
  state.value.vehicle === null &&
  VEHICLE_ACTION_NAMES.has(actionName);
