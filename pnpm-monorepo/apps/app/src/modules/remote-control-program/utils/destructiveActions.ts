import {
  isDestructiveGameAction,
  type DestructiveGameActionName,
} from "@sam-monorepo/domain";

/**
 * The effect of each destructive action. The control UIs protect them: the
 * Game Telemetry Inspector asks first, and the Game MFD needs a long press.
 */
const DESTRUCTIVE_ACTION_TEXTS: Readonly<
  Record<DestructiveGameActionName, string>
> = {
  v_self_destruct: "Damit startet die Selbstzerstörung des Schiffs.",
  v_eject:
    "Damit wird der Spieler mit dem Schleudersitz aus dem Schiff katapultiert.",
  v_emergency_exit:
    "Damit verlässt der Spieler sofort seinen Sitz (Notausstieg).",
  v_jettison_volatile_cargo: "Damit wird die instabile Fracht abgeworfen.",
};

/** Undefined for an action that is not destructive */
export const getDestructiveActionText = (actionName: string) =>
  isDestructiveGameAction(actionName)
    ? DESTRUCTIVE_ACTION_TEXTS[actionName]
    : undefined;
