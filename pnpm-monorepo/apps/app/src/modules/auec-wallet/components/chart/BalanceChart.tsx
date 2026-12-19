"use client";

import { CHART_COLORS } from "@/modules/common/components/chart/chartColors";
import { getTimeTicks } from "@/modules/common/utils/timeTicks";
import type { AuecWalletTimeRange } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getPatchLineLabel,
  type BalanceChartPatch,
} from "./balanceChartPatches";
import type { BalanceChartPoint } from "./balanceChartPoints";
import { BalanceChartTooltip } from "./BalanceChartTooltip";
import { DragZoom } from "./DragZoom";
import { PatchLabel } from "./PatchLabel";

/** The space that the label of one tick of the time axis needs, in pixels */
const PIXELS_PER_TIME_TICK = 90;

const balanceAxisFormat = new Intl.NumberFormat("de-DE", {
  notation: "compact",
  maximumFractionDigits: 1,
});

interface Props {
  readonly className?: string;
  readonly points: readonly BalanceChartPoint[];
  /** Milliseconds */
  readonly start: number;
  /** Milliseconds */
  readonly end: number;
  /**
   * A patch outside of the time axis has no line. The tooltip shows the patch
   * of each value.
   */
  readonly patches: readonly BalanceChartPatch[];
  readonly onZoom: (range: AuecWalletTimeRange) => void;
}

/**
 * The balance as a step line: it changes at each point and stays until the
 * next one. A single series, thus the heading names it and the graph has no
 * legend. The tooltip and the arrow keys (the accessibility layer of
 * Recharts) give each value.
 */
export const BalanceChart = ({
  className,
  points,
  start,
  end,
  patches,
  onZoom,
}: Props) => {
  const [width, setWidth] = useState(0);
  const { ticks, formatTick } = getTimeTicks(
    start,
    end,
    Math.floor(width / PIXELS_PER_TIME_TICK),
  );

  return (
    <div
      className={clsx(
        "h-64 select-none sm:h-80 xl:h-auto xl:min-h-80 xl:flex-1",
        // The arrow keys move the tooltip when the graph has the focus
        "[&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-offset-4 [&_.recharts-surface:focus-visible]:outline-interaction-700 [&_.recharts-surface:not(:focus-visible)]:outline-none",
        className,
      )}
    >
      <ResponsiveContainer
        width="100%"
        height="100%"
        onResize={(newWidth) => setWidth(newWidth)}
      >
        <LineChart
          data={[...points]}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          title="Verlauf des Kontostands"
        >
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />

          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={[start, end]}
            allowDataOverflow
            ticks={ticks}
            tickFormatter={formatTick}
            tick={{ fill: CHART_COLORS.text, fontSize: 12 }}
            stroke={CHART_COLORS.axis}
            tickLine={false}
          />

          <YAxis
            dataKey="balance"
            type="number"
            domain={["auto", "auto"]}
            width="auto"
            niceTicks="snap125"
            tickFormatter={(value: number) => balanceAxisFormat.format(value)}
            tick={{ fill: CHART_COLORS.text, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />

          {patches.map((patch) => (
            <ReferenceLine
              key={patch.id}
              x={patch.releasedAt.getTime()}
              stroke={
                patch.isWipe ? CHART_COLORS.wipeLine : CHART_COLORS.patchLine
              }
              strokeWidth={patch.isWipe ? 2 : 1}
              label={(labelProps) => (
                <PatchLabel {...labelProps} text={getPatchLineLabel(patch)} />
              )}
            />
          ))}

          <Line
            dataKey="balance"
            type="stepAfter"
            stroke={CHART_COLORS.line}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            dot={false}
            activeDot={{
              r: 4,
              fill: CHART_COLORS.line,
              stroke: CHART_COLORS.surface,
              strokeWidth: 2,
            }}
            isAnimationActive={false}
          />

          <Tooltip
            content={(tooltipProps) => (
              <BalanceChartTooltip {...tooltipProps} patches={patches} />
            )}
            cursor={{ stroke: CHART_COLORS.text, strokeWidth: 1 }}
            isAnimationActive={false}
          />

          <DragZoom onZoom={onZoom} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
