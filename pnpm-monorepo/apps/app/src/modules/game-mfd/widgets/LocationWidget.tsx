"use client";

import type { DashboardWidgetType } from "@sam-monorepo/domain";
import { GaugeFieldId, type LocationValue } from "@sam-monorepo/domain";
import clsx from "clsx";
import { HudLabel } from "../components/hud/HudLabel";
import { GaugeLamp } from "../gauges/GaugeLamp";
import type { StateWidgetProps } from "./widgetDefinition";

/** The smallest level as the title, and the larger levels above it */
export const LocationWidget = ({
  widget,
  data: { locations, jurisdiction, is_armistice_zone },
}: StateWidgetProps<DashboardWidgetType.Location, LocationValue>) => {
  const place = locations.at(-1)?.name;
  const parents = locations
    .slice(0, -1)
    .map(({ name }) => name)
    .join(" / ");
  const jurisdictionText = jurisdiction && `Jurisdiction: ${jurisdiction.name}`;
  const hasDetails = widget.height > 1;

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between">
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-1.5">
        {hasDetails && parents && (
          <HudLabel className="truncate text-sm" title={parents}>
            {parents}
          </HudLabel>
        )}
        <span
          className={clsx("truncate font-medium", {
            "text-3xl": hasDetails,
            "text-2xl": !hasDetails,
          })}
          title={place}
        >
          {place}
        </span>
      </div>

      {hasDetails && (
        <div className="flex items-end justify-between gap-3">
          <HudLabel
            className="min-w-0 truncate text-sm"
            title={jurisdictionText ?? undefined}
          >
            {jurisdictionText}
          </HudLabel>
          {is_armistice_zone && (
            <GaugeLamp
              fieldId={GaugeFieldId.ArmisticeZone}
              className="shrink-0 px-2 py-1"
            />
          )}
        </div>
      )}
    </div>
  );
};
