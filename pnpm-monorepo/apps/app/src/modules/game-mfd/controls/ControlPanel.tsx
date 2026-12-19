"use client";

import { ControlKey } from "./ControlKey";
import { GAME_CONTROLS, type GameControlId } from "./gameControls";
import { usePlayerStatus } from "./useGameControl";

interface Props {
  /** In the order of their importance: without space, the last ones are away */
  readonly controlIds: readonly GameControlId[];
  readonly isDisplayOnly: boolean;
  /** How many keys fit into one row */
  readonly columns: number;
  readonly rows: number;
  /** A second line with the position, for example "ON" */
  readonly hasPositionTexts?: boolean;
  /** The icon next to the label, for keys that are wider than high */
  readonly hasIconsBeside?: boolean;
}

/**
 * The keys of a list of controls. A control that the vehicle or the seat does
 * not have is hidden. Without a vehicle, the keys keep their places.
 */
export const ControlPanel = ({
  controlIds,
  isDisplayOnly,
  columns,
  rows,
  hasPositionTexts = false,
  hasIconsBeside = false,
}: Props) => {
  const status = usePlayerStatus();

  const shownControlIds = controlIds
    .filter(
      (controlId) =>
        !status?.vehicle || GAME_CONTROLS[controlId].read(status) !== null,
    )
    .slice(0, columns * rows);

  return (
    <div
      className="grid min-h-0 flex-1 gap-1.5"
      style={{
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
      }}
    >
      {shownControlIds.map((controlId) => (
        <div key={controlId} className="flex min-h-0 min-w-0">
          <ControlKey
            controlId={controlId}
            isDisplayOnly={isDisplayOnly}
            iconClassName={hasPositionTexts ? "size-9" : "size-7"}
            hasPositionText={hasPositionTexts}
            hasIconBeside={hasIconsBeside}
          />
        </div>
      ))}
    </div>
  );
};
