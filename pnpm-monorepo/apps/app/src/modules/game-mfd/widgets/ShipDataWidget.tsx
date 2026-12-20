"use client";

import type { VehicleStatus } from "@sam-monorepo/domain";
import { HudIcon } from "../components/hud/HudIcon";
import { HudLabel } from "../components/hud/HudLabel";
import { formatShipName } from "../utils/formatShipName";
import { HudIconName } from "../utils/hudIcons";

interface Props {
  readonly data: VehicleStatus;
}

export const ShipDataWidget = ({ data: { name, manufacturer } }: Props) => {
  const shipName = formatShipName(name);

  return (
    <div className="flex min-h-0 flex-1 items-center gap-4">
      <HudIcon
        name={HudIconName.Ship}
        className="size-15 shrink-0 text-(--hud-accent)"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-2xl font-medium" title={shipName}>
          {shipName}
        </span>
        {manufacturer && (
          <HudLabel className="truncate text-sm" title={manufacturer}>
            {manufacturer}
          </HudLabel>
        )}
      </div>
    </div>
  );
};
