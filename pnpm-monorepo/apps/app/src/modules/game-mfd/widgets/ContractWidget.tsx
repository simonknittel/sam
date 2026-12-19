"use client";

import type {
  DashboardWidgetType,
  TrackedContract,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { HudBar } from "../components/hud/HudBar";
import { HudNumber } from "../components/hud/HudNumber";
import { formatClock } from "../gauges/formatGaugeNumber";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { formatHudNumber } from "../utils/formatHudNumber";
import type { StateWidgetProps } from "./widgetDefinition";

const MILLISECONDS_PER_SECOND = 1_000;

/** More segments are too narrow */
const MAXIMUM_SEGMENTS = 20;

/** A lower widget has one line for the title and one for the objective */
const MINIMUM_HEIGHT_WITH_LINES = 3;

export const ContractWidget = ({
  widget,
  data: contract,
}: StateWidgetProps<DashboardWidgetType.Contract, TrackedContract>) => {
  const hasLines = widget.height >= MINIMUM_HEIGHT_WITH_LINES;
  const { now } = useDashboardRuntime();
  const {
    title,
    objective,
    objectives_completed: completed,
    objectives_total: total,
    ends_at,
  } = contract;

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
      <div className="flex min-h-0 flex-col gap-2">
        <span
          className={clsx("font-medium", {
            "line-clamp-2 text-2xl": hasLines,
            "truncate text-xl": !hasLines,
          })}
          title={title}
        >
          {title}
        </span>
        {objective && (
          <p
            className={clsx("text-base leading-snug text-(--hud-dim)", {
              "line-clamp-3": hasLines,
              truncate: !hasLines,
            })}
            title={objective}
          >
            {objective}
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex items-baseline justify-between">
          {total > 0 && (
            <HudNumber
              value={completed}
              format={(shownValue) => ({
                text: formatHudNumber(shownValue),
                unit: `of ${total}`,
              })}
              className="text-2xl"
            />
          )}
          {ends_at !== null && (
            <span className="text-2xl font-medium tabular-nums">
              {formatClock((ends_at - now.getTime()) / MILLISECONDS_PER_SECOND)}
            </span>
          )}
        </div>
        {total > 0 && (
          <HudBar
            percent={(completed / total) * 100}
            segments={Math.min(total, MAXIMUM_SEGMENTS)}
            className="h-4"
          />
        )}
      </div>
    </div>
  );
};
