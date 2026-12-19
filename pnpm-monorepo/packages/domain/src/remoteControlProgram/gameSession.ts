import { GameSessionState } from "./gameTelemetryDefinitions.js";

/**
 * In the main menu and in a loading screen. The last values of the player, the
 * vehicle and the location stay current for a short time there, but are no
 * longer correct.
 */
export const isOutsideOfUniverse = (
  /** A raw value (see `GameSessionState`). Null: unknown. */
  sessionState: number | null,
) =>
  sessionState === GameSessionState.FrontEnd ||
  sessionState === GameSessionState.Loading;
