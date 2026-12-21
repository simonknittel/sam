import { CapabilityId, type StateCapabilityId } from "./catalog.js";
import { GameSessionState } from "./gameTelemetryDefinitions.js";

/**
 * The states that tell whether and where a citizen plays. The friend list,
 * the lineup status and the candidates of the group widgets of the Game MFD
 * read only these (decision 76).
 */
export const PRESENCE_CAPABILITY_IDS = [
  CapabilityId.PlayerStatus,
  CapabilityId.Location,
  CapabilityId.GameSession,
] as const satisfies readonly StateCapabilityId[];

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
