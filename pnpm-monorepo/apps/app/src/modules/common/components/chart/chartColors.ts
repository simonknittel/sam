/**
 * The colors of a graph on the surface of a tile (`bg-secondary`,
 * approximately #262626) and of a popover (black). SVG attributes take no CSS
 * variables, thus the values are literal. The color of the line passed the
 * palette check of the dataviz skill on both surfaces, the color of a wipe on
 * the surface of a tile (contrast, lightness, color vision deficiency).
 */
export const CHART_COLORS = {
  /** The line of a graph with one series */
  line: "#338ced",
  wipeLine: "#e76624",
  patchLine: "#7a7a7a",
  grid: "#383838",
  axis: "#4a4a4a",
  /** The text of the axes and the labels: not the color of a mark */
  text: "#9c9c9c",
  selection: "#ffffff",
  surface: "#262626",
} as const;
