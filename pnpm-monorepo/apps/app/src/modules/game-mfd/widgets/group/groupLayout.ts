import {
  DashboardGroupCellKind,
  DashboardGroupLayout,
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
  ...cells.map(({ kind }) => ROW_CELL_WIDTHS[kind]),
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
 * The grid of the cards and the tiles with the largest slots. It depends only
 * on the number of slots and on the design size, thus not on the size of the
 * tile.
 */
export const arrangeGroupGrid = (
  layout: DashboardGroupLayout,
  slotCount: number,
  slotSize: DashboardWidgetSize,
): GridArrangement => {
  const designSize = DESIGN_SIZES[layout];
  const areaWidth = designSize.width - SLOT_AREA_INSETS.width;
  const areaHeight = designSize.height - SLOT_AREA_INSETS.height;

  let best = { columns: 1, rows: Math.max(slotCount, 1), scale: 0 };
  for (let columns = 1; columns <= slotCount; columns++) {
    const rows = Math.ceil(slotCount / columns);
    const scale = Math.min(
      areaWidth / (columns * slotSize.width),
      areaHeight / (rows * slotSize.height),
    );
    if (scale > best.scale) best = { columns, rows, scale };
  }

  return { columns: best.columns, rows: best.rows };
};
