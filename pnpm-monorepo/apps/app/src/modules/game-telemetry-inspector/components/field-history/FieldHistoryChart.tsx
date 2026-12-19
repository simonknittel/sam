"use client";

import { CHART_COLORS } from "@/modules/common/components/chart/chartColors";
import { getTimeTicks } from "@/modules/common/utils/timeTicks";
import type { RouterOutputs } from "@/trpc/react";
import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import {
  toFieldHistoryPoints,
  type FieldHistoryPoint,
} from "../../utils/fieldHistoryPoints";
import { formatTimeWithSeconds } from "../../utils/formatTimeWithSeconds";

/** The space that the label of one tick of the time axis needs, in pixels */
const PIXELS_PER_TIME_TICK = 60;

const axisFormat = new Intl.NumberFormat("de-DE", {
  notation: "compact",
  maximumSignificantDigits: 4,
});

/** Without the noise of the floats of the game, for example 2.7e-7 */
const valueFormat = new Intl.NumberFormat("de-DE", {
  maximumFractionDigits: 4,
});

interface Props {
  readonly history: RouterOutputs["gameTelemetryInspector"]["readFieldHistory"];
  /** The name of the graph for a screen reader */
  readonly title: string;
}

/**
 * The value as a step line, with a gap where the game gave no data. A single
 * series, thus the path above names it and the graph has no legend. The
 * tooltip and the arrow keys (the accessibility layer of Recharts) give each
 * value.
 */
export const FieldHistoryChart = ({ history, title }: Props) => {
  const [width, setWidth] = useState(0);
  const start = history.start.getTime();
  const end = history.end.getTime();
  const { ticks, formatTick } = getTimeTicks(
    start,
    end,
    Math.floor(width / PIXELS_PER_TIME_TICK),
  );

  return (
    <div className="h-full [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-interaction-700 [&_.recharts-surface:not(:focus-visible)]:outline-none">
      <ResponsiveContainer
        width="100%"
        height="100%"
        onResize={(newWidth) => setWidth(newWidth)}
      >
        <LineChart
          data={toFieldHistoryPoints(history.steps, history.end)}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          title={title}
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
            dataKey="value"
            type="number"
            domain={["auto", "auto"]}
            width="auto"
            niceTicks="snap125"
            tickCount={4}
            tickFormatter={(value: number) => axisFormat.format(value)}
            tick={{ fill: CHART_COLORS.text, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />

          <Line
            dataKey="value"
            type="stepAfter"
            stroke={CHART_COLORS.line}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            dot={false}
            activeDot={{
              r: 4,
              fill: CHART_COLORS.line,
              stroke: "#000000",
              strokeWidth: 2,
            }}
            isAnimationActive={false}
          />

          <Tooltip
            content={FieldHistoryTooltip}
            cursor={{ stroke: CHART_COLORS.text, strokeWidth: 1 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

type FieldHistoryTooltipProps = Pick<TooltipContentProps, "active" | "payload">;

const FieldHistoryTooltip = ({ active, payload }: FieldHistoryTooltipProps) => {
  const point = payload?.at(0)?.payload as FieldHistoryPoint | undefined;
  const value = point?.value ?? null;
  if (!active || !point || value === null) return null;

  return (
    <div className="rounded-secondary border border-white/10 bg-neutral-900 px-3 py-2 shadow-lg">
      <p className="font-bold">{valueFormat.format(value)}</p>
      <p className="text-white/60">
        {formatTimeWithSeconds(new Date(point.time))}
      </p>
    </div>
  );
};
