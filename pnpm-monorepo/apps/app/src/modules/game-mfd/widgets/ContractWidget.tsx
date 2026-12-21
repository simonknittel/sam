"use client";

import type {
  DashboardWidgetType,
  TrackedContract,
} from "@sam-monorepo/domain";
import { HudBar } from "../components/hud/HudBar";
import { HudNumber } from "../components/hud/HudNumber";
import { formatClock } from "../gauges/formatGaugeNumber";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { formatHudNumber } from "../utils/formatHudNumber";
import type { StateWidgetProps } from "./widgetDefinition";

const MILLISECONDS_PER_SECOND = 1_000;

/** More segments are too narrow */
const MAXIMUM_SEGMENTS = 20;

export const ContractWidget = ({
  data: contract,
}: StateWidgetProps<DashboardWidgetType.Contract, TrackedContract>) => {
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
        {title && (
          <span className="line-clamp-2 text-2xl font-medium" title={title}>
            {title}
          </span>
        )}
        {objective && (
          <p
            className="line-clamp-3 text-base leading-snug text-(--hud-dim)"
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
