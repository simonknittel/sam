import { useState } from "react";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";

/**
 * The new state usually arrives within one second after the game applied an
 * action, and later when the game needs time for the change. Without it after
 * this time, the game possibly changed nothing.
 */
const STATE_CHANGE_TIMEOUT_MILLISECONDS = 5_000;

interface AppliedPress<Value> {
  readonly previousValue: Value;
  /** On the time of SAM */
  readonly endsAt: number;
}

/**
 * The press of a key that changes a shown value, for example the position of
 * a control. The change is pending from the answer of the game until the new
 * value arrives. `value`: null when no state tells it.
 */
export const usePendingPress = <Value>(value: Value | null) => {
  const { now } = useDashboardRuntime();
  const [appliedPress, setAppliedPress] = useState<AppliedPress<Value> | null>(
    null,
  );

  /**
   * `request`: true when the game applied the action. `isChangeExpected`:
   * false when the action does not change the value.
   */
  const press = async (
    request: () => Promise<boolean>,
    isChangeExpected: boolean,
  ) => {
    setAppliedPress(null);
    const pressedAt = performance.now();
    const isApplied = await request();
    if (!isApplied || !isChangeExpected || value === null) return;

    setAppliedPress({
      previousValue: value,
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
      appliedPress.previousValue === value &&
      now.getTime() < appliedPress.endsAt,
    press,
  };
};
