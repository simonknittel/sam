import type { GameActionName } from "@sam-monorepo/domain";

/**
 * The actions that the owner cannot undo, or that harm the player or the
 * ship, with the text of their effect. The control UIs protect them: the Game
 * Telemetry Inspector asks first, and the Game MFD needs a
 * long press. StarDeck protects the same actions.
 */
const DESTRUCTIVE_ACTION_TEXTS: ReadonlyMap<string, string> = new Map<
  GameActionName,
  string
>([
  ["v_self_destruct", "Damit startet die Selbstzerstörung des Schiffs."],
  [
    "v_eject",
    "Damit wird der Spieler mit dem Schleudersitz aus dem Schiff katapultiert.",
  ],
  [
    "v_emergency_exit",
    "Damit verlässt der Spieler sofort seinen Sitz (Notausstieg).",
  ],
  ["v_jettison_volatile_cargo", "Damit wird die instabile Fracht abgeworfen."],
]);

/** Undefined for an action that is not destructive */
export const getDestructiveActionText = (actionName: string) =>
  DESTRUCTIVE_ACTION_TEXTS.get(actionName);
