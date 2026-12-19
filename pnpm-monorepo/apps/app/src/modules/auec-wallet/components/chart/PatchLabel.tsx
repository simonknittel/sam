import { CHART_COLORS } from "@/modules/common/components/chart/chartColors";
import { usePlotArea, type LabelProps } from "recharts";

/** The space between the line and its label, in pixels */
const LABEL_OFFSET = 4;

const FONT_SIZE = 12;

type Props = LabelProps & {
  readonly text: string;
};

/**
 * The version of a patch along the left side of its line, from the top of
 * the plot downwards. Vertical labels of close patches do not overlap. A
 * line at the left edge of the plot has its label on the right side, away
 * from the labels of the axis.
 */
export const PatchLabel = ({ viewBox, text }: Props) => {
  const plotArea = usePlotArea();
  if (!viewBox || !("x" in viewBox) || !("y" in viewBox)) return null;

  const lineX = viewBox.x ?? 0;
  const isAtLeftEdge =
    plotArea !== undefined && lineX - plotArea.x < FONT_SIZE + LABEL_OFFSET;
  // The rotation puts the glyphs on the left side of the baseline
  const x = isAtLeftEdge
    ? lineX + LABEL_OFFSET + FONT_SIZE
    : lineX - LABEL_OFFSET;
  const y = (viewBox.y ?? 0) + LABEL_OFFSET;

  return (
    <text
      x={x}
      y={y}
      transform={`rotate(-90 ${x} ${y})`}
      textAnchor="end"
      fill={CHART_COLORS.text}
      fontSize={FONT_SIZE}
    >
      {text}
    </text>
  );
};
