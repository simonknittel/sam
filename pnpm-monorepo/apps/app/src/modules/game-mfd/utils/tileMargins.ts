import { DashboardSpacing } from "@sam-monorepo/domain";

/** The margin of a tile on each side, as a part of the size of a cell */
export const TILE_MARGINS: Readonly<Record<DashboardSpacing, number>> = {
  [DashboardSpacing.None]: 0,
  [DashboardSpacing.Small]: 0.02,
  [DashboardSpacing.Medium]: 0.045,
  [DashboardSpacing.Large]: 0.09,
};
