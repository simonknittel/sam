"use client";

import { ControlKey } from "./ControlKey";
import { GAME_CONTROLS, type GameControlId } from "./gameControls";
import { usePlayerStatus } from "./useGameControl";

/** The title of a tile and its padding, in cells */
export const TITLE_HEIGHT = 0.45;

const MINIMUM_HEIGHT_WITH_POSITION_TEXT = 1.1;
const MINIMUM_HEIGHT_WITH_READOUT_ICON = 0.9;

interface Props {
  /** In the order of their importance: without space, the last ones are away */
  readonly controlIds: readonly GameControlId[];
  readonly isDisplayOnly: boolean;
  /** How many keys fit into one row */
  readonly columns: number;
  readonly rows: number;
  /** The space for all rows, in cells. Low keys show less. */
  readonly height: number;
  /** A second line with the position, for example "ON", when it fits */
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
  height,
  hasPositionTexts = false,
  hasIconsBeside = false,
}: Props) => {
  const status = usePlayerStatus();
  const keyHeight = height / rows;
  const showsPositionTexts =
    hasPositionTexts && keyHeight >= MINIMUM_HEIGHT_WITH_POSITION_TEXT;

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
            iconClassName={showsPositionTexts ? "size-9" : "size-7"}
            hasPositionText={showsPositionTexts}
            hasReadoutIcon={keyHeight >= MINIMUM_HEIGHT_WITH_READOUT_ICON}
            hasIconBeside={hasIconsBeside}
          />
        </div>
      ))}
    </div>
  );
};
