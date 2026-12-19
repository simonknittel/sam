import { useState } from "react";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { usePlayerStatusState } from "../runtime/usePlayerStatusState";
import {
  GAME_CONTROLS,
  getControlAction,
  type ControlPosition,
  type GameControlId,
} from "./gameControls";

/**
 * The new state arrives up to approximately 3 seconds after the game applied
 * an action. Without it after this time, the game possibly changed nothing.
 */
const STATE_CHANGE_TIMEOUT_MILLISECONDS = 5_000;

interface AppliedPress {
  readonly previousPosition: ControlPosition;
  /** On the time of SAM */
  readonly endsAt: number;
}

/**
 * One control with its state, its press and its pending state: from the press
 * until the state changes. `reading` is null when the vehicle or the seat
 * does not have the control.
 */
export const useGameControl = (controlId: GameControlId) => {
  const { now, pendingActionNames, requestAction } = useDashboardRuntime();
  const state = usePlayerStatusState();
  const [appliedPress, setAppliedPress] = useState<AppliedPress | null>(null);

  const control = GAME_CONTROLS[controlId];
  const reading = state ? control.read(state) : null;
  const position = reading?.position ?? null;
  const actionName = getControlAction(control, position);

  const { on, off, toggle } = control.actions;
  const isRequestPending = [on, off, toggle].some(
    (name) => name !== undefined && pendingActionNames.has(name),
  );
  const isChangePending =
    appliedPress !== null &&
    appliedPress.previousPosition === position &&
    now.getTime() < appliedPress.endsAt;

  const press = async () => {
    if (actionName === null || position === null) return;

    setAppliedPress(null);
    const pressedAt = performance.now();
    if (await requestAction(actionName, null))
      setAppliedPress({
        previousPosition: position,
        // `now` is the time of the press, and the answer can take seconds
        endsAt:
          now.getTime() +
          (performance.now() - pressedAt) +
          STATE_CHANGE_TIMEOUT_MILLISECONDS,
      });
  };

  return {
    control,
    reading,
    positionText: position === null ? null : control.positionTexts[position],
    isPending: isRequestPending || isChangePending,
    /** The action of a press. Null for example while the landing gear moves. */
    actionName,
    press,
  };
};
