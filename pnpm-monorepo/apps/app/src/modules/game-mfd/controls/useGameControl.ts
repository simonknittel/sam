import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { usePlayerStatusState } from "../runtime/usePlayerStatusState";
import {
  GAME_CONTROLS,
  getControlAction,
  type GameControlId,
} from "./gameControls";
import { usePendingPress } from "./usePendingPress";

/**
 * One control with its state, its press and its pending state: from the press
 * until the state changes. `reading` is null when the vehicle or the seat
 * does not have the control.
 */
export const useGameControl = (controlId: GameControlId) => {
  const { pendingActionNames } = useDashboardRuntime();
  const state = usePlayerStatusState();

  const control = GAME_CONTROLS[controlId];
  const reading = state ? control.read(state) : null;
  const position = reading?.position ?? null;
  const actionName = getControlAction(control, position);
  const { isChangePending, press } = usePendingPress(position);

  const { on, off, toggle } = control.actions;
  const isRequestPending = [on, off, toggle].some(
    (name) => name !== undefined && pendingActionNames.has(name),
  );

  return {
    control,
    reading,
    positionText: position === null ? null : control.positionTexts[position],
    isPending: isRequestPending || isChangePending,
    /** The action of a press. Null for example while the landing gear moves. */
    actionName,
    press: async () => {
      if (actionName === null) return;

      await press({
        actionName,
        holdMilliseconds: null,
        isChangeExpected: true,
      });
    },
  };
};
