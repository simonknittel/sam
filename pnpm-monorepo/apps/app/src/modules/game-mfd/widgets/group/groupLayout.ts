import {
  DashboardGroupCellKind,
  DashboardGroupLayout,
  GaugeDisplay,
  type DashboardGroupCell,
  type DashboardWidgetSize,
} from "@sam-monorepo/domain";

/**
 * The sizes of the parts of a slot, in cells. A slot gets the space of its
 * layout, and its content scales so that this design fits into the slot (see
 * `GroupSlot`).
 */
const NAME_WIDTH = 1.4;
const ROW_HEIGHT = 0.42;
const ROW_CELL_WIDTHS: Readonly<Record<DashboardGroupCellKind, number>> = {
  [DashboardGroupCellKind.Gauge]: 1,
  [DashboardGroupCellKind.Action]: 0.6,
};
/** For example the name of a ship */
const ROW_TEXT_WIDTH = 1.6;

const COLUMN_WIDTH = 0.9;
/** The name stands vertically */
const COLUMN_NAME_HEIGHT = 1;
const COLUMN_CELL_HEIGHTS: Readonly<Record<DashboardGroupCellKind, number>> = {
  [DashboardGroupCellKind.Gauge]: 0.5,
  [DashboardGroupCellKind.Action]: 0.55,
};

const CARD_WIDTH = 2;
const CARD_NAME_HEIGHT = 0.32;
const CARD_GAUGE_HEIGHT = 0.32;
const CARD_KEYS_HEIGHT = 0.5;
const CARD_PADDING = 0.2;

const TILE_SIZE: DashboardWidgetSize = { width: 1.2, height: 1.1 };

/**
 * The design size of the widget: the frame and the head. It does not depend
 * on the number of citizens, else the widget looks different with each
 * number. The slots scale on their own.
 */
const DESIGN_SIZES: Readonly<
  Record<DashboardGroupLayout, DashboardWidgetSize>
> = {
  [DashboardGroupLayout.Rows]: { width: 6, height: 4 },
  [DashboardGroupLayout.Cards]: { width: 6, height: 4 },
  [DashboardGroupLayout.Columns]: { width: 6, height: 4 },
  [DashboardGroupLayout.Tiles]: { width: 6, height: 3 },
};

/** The space of the slots in the design size: without the frame and the head */
const SLOT_AREA_INSETS: DashboardWidgetSize = { width: 0.3, height: 0.7 };

export const getGroupDesignSize = (layout: DashboardGroupLayout) =>
  DESIGN_SIZES[layout];

const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0);

/** The width of each part of a row, in the order of the row */
export const getRowTracks = (cells: readonly DashboardGroupCell[]) => [
  NAME_WIDTH,
  ...cells.map((cell) =>
    cell.kind === DashboardGroupCellKind.Gauge &&
    cell.display === GaugeDisplay.Text
      ? ROW_TEXT_WIDTH
      : ROW_CELL_WIDTHS[cell.kind],
  ),
];

/** The height of each part of a column, in the order of the column */
export const getColumnTracks = (cells: readonly DashboardGroupCell[]) => [
  COLUMN_NAME_HEIGHT,
  ...cells.map(({ kind }) => COLUMN_CELL_HEIGHTS[kind]),
];

/** For `grid-template-columns` or `grid-template-rows` */
export const toGridTracks = (tracks: readonly number[]) =>
  tracks.map((track) => `minmax(0, ${track}fr)`).join(" ");

export const getSlotSize = (
  layout: DashboardGroupLayout,
  cells: readonly DashboardGroupCell[],
): DashboardWidgetSize => {
  switch (layout) {
    case DashboardGroupLayout.Rows:
      return { width: sum(getRowTracks(cells)), height: ROW_HEIGHT };
    case DashboardGroupLayout.Columns:
      return { width: COLUMN_WIDTH, height: sum(getColumnTracks(cells)) };
    case DashboardGroupLayout.Cards: {
      const gaugeCount = cells.filter(
        ({ kind }) => kind === DashboardGroupCellKind.Gauge,
      ).length;
      const hasKeys = gaugeCount < cells.length;

      return {
        width: CARD_WIDTH,
        height:
          CARD_PADDING +
          CARD_NAME_HEIGHT +
          gaugeCount * CARD_GAUGE_HEIGHT +
          (hasKeys ? CARD_KEYS_HEIGHT : 0),
      };
    }
    case DashboardGroupLayout.Tiles:
      return TILE_SIZE;
    default:
      throw new Error(`Unknown group layout: ${layout satisfies never}`);
  }
};

export interface GridArrangement {
  readonly columns: number;
  readonly rows: number;
}

/**
 * Grids with slots that are at most this much smaller than the largest slots
 * count as equal. Of these, the grid with the slot proportions nearest to the
 * design of the slot wins. Example: a wide widget shows 7 cards as 4 + 3 wide
 * cards, not as 7 tall cards with a small difference in size.
 */
const EQUAL_SCALE_TOLERANCE = 0.05;

/**
 * The grid of the cards and the tiles with the largest slots, in the
 * proportions of the widget. It uses the size of the widget in the document,
 * not a measurement, thus a widget looks the same on each screen.
 */
export const arrangeGroupGrid = (
  layout: DashboardGroupLayout,
  slotCount: number,
  slotSize: DashboardWidgetSize,
  widgetSize: DashboardWidgetSize,
): GridArrangement => {
  const designSize = DESIGN_SIZES[layout];
  // As in `HudScale`: the smaller side gives the scale, and the other side
  // keeps the space that is left
  const widgetScale = Math.min(
    widgetSize.width / designSize.width,
    widgetSize.height / designSize.height,
  );
  const areaWidth = widgetSize.width / widgetScale - SLOT_AREA_INSETS.width;
  const areaHeight = widgetSize.height / widgetScale - SLOT_AREA_INSETS.height;
  const slotProportion = slotSize.width / slotSize.height;
  const count = Math.max(slotCount, 1);

  const arrangements = [];
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    // Fewer columns give the same rows, thus this grid has an empty column
    if (columns > 1 && Math.ceil(count / (columns - 1)) === rows) continue;

    const cellWidth = areaWidth / columns;
    const cellHeight = areaHeight / rows;
    arrangements.push({
      columns,
      rows,
      scale: Math.min(cellWidth / slotSize.width, cellHeight / slotSize.height),
      distortion: Math.abs(Math.log(cellWidth / cellHeight / slotProportion)),
    });
  }

  const largestScale = Math.max(...arrangements.map(({ scale }) => scale));
  const best = arrangements
    .filter(({ scale }) => scale >= largestScale * (1 - EQUAL_SCALE_TOLERANCE))
    .reduce((nearest, arrangement) =>
      arrangement.distortion < nearest.distortion ? arrangement : nearest,
    );

  return { columns: best.columns, rows: best.rows };
};
