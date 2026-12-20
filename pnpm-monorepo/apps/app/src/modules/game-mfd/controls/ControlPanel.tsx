"use client";

import clsx from "clsx";
import { usePlayerStatusState } from "../runtime/usePlayerStatusState";
import { ControlKey } from "./ControlKey";
import { GAME_CONTROLS, type GameControlId } from "./gameControls";

interface Props {
  readonly controlIds: readonly GameControlId[];
  readonly isDisplayOnly: boolean;
  /** How many keys are in one row */
  readonly columns: number;
  /** A second line with the position, for example "ON" */
  readonly hasPositionTexts?: boolean;
  /**
   * For keys that are lower than one cell: smaller icons, and no icons with
   * "display only", because the texts need the space
   */
  readonly hasLowKeys?: boolean;
}

/**
 * The keys of a list of controls. A control that the vehicle or the seat does
 * not have is hidden. Without a vehicle, the keys keep their places.
 */
export const ControlPanel = ({
  controlIds,
  isDisplayOnly,
  columns,
  hasPositionTexts = false,
  hasLowKeys = false,
}: Props) => {
  const state = usePlayerStatusState();
  const shownControlIds = controlIds.filter(
    (controlId) =>
      !state?.value.vehicle || GAME_CONTROLS[controlId].read(state) !== null,
  );

  return (
    <div
      className="grid min-h-0 flex-1 gap-1.5"
      style={{
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        // Also with hidden controls, the keys have the same height
        gridTemplateRows: `repeat(${Math.ceil(controlIds.length / columns)}, minmax(0, 1fr))`,
      }}
    >
      {shownControlIds.map((controlId) => (
        <div key={controlId} className="flex min-h-0 min-w-0">
          <ControlKey
            controlId={controlId}
            isDisplayOnly={isDisplayOnly}
            iconClassName={clsx({
              "size-9": !hasLowKeys,
              "size-7": hasLowKeys,
            })}
            hasPositionText={hasPositionTexts}
            hasReadoutIcon={!hasLowKeys}
          />
        </div>
      ))}
    </div>
  );
};
