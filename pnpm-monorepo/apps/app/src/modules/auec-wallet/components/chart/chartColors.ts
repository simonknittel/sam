/**
 * The colors of the graph on the surface of a tile (`bg-secondary`,
 * approximately #262626). SVG attributes take no CSS variables, thus the
 * values are literal. The colors of the line and of a wipe passed the palette
 * check of the dataviz skill on this surface (contrast, lightness, color
 * vision deficiency).
 */
export const CHART_COLORS = {
  balanceLine: "#338ced",
  wipeLine: "#e76624",
  patchLine: "#7a7a7a",
  grid: "#383838",
  axis: "#4a4a4a",
  /** The text of the axes and the labels: not the color of a mark */
  text: "#9c9c9c",
  selection: "#ffffff",
  surface: "#262626",
} as const;
