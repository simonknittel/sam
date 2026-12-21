import type { GameActionName } from "@sam-monorepo/domain";
import { useState } from "react";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import type { ControlPosition } from "./gameControls";

/**
 * The new state usually arrives within one second after the game applied an
 * action, and later when the game needs time for the change. Without it after
 * this time, the game possibly changed nothing.
 */
export const STATE_CHANGE_TIMEOUT_MILLISECONDS = 5_000;

interface AppliedPress {
  readonly previousPosition: ControlPosition;
  /** On the time of SAM */
  readonly endsAt: number;
}

interface Press {
  readonly actionName: GameActionName;
  readonly holdMilliseconds: number | null;
  /** False: the action does not change the position */
  readonly isChangeExpected: boolean;
}

/**
 * The press of a key whose control has a position. The change is pending from
 * the answer of the game until the new position arrives. `position`: null when
 * no state tells it.
 */
export const usePendingPress = (position: ControlPosition | null) => {
  const { now, requestAction } = useDashboardRuntime();
  const [appliedPress, setAppliedPress] = useState<AppliedPress | null>(null);

  const press = async ({
    actionName,
    holdMilliseconds,
    isChangeExpected,
  }: Press) => {
    setAppliedPress(null);
    const pressedAt = performance.now();
    const isApplied = await requestAction(actionName, holdMilliseconds);
    if (!isApplied || !isChangeExpected || position === null) return;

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
    isChangePending:
      appliedPress !== null &&
      appliedPress.previousPosition === position &&
      now.getTime() < appliedPress.endsAt,
    press,
  };
};
