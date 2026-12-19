"use client";

import { HudIcon } from "../components/hud/HudIcon";
import { HudLabel } from "../components/hud/HudLabel";
import { HudIconName } from "../utils/hudIcons";
import type { VehicleData } from "./defineVehicleWidget";

interface Props {
  readonly data: VehicleData;
}

export const ShipDataWidget = ({ data: { vehicle } }: Props) => (
  <div className="flex min-h-0 flex-1 items-center gap-4">
    <HudIcon
      name={HudIconName.Ship}
      className="size-15 shrink-0 text-(--hud-accent)"
    />
    <div className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-2xl font-medium" title={vehicle.name}>
        {vehicle.name}
      </span>
      {vehicle.manufacturer && (
        <HudLabel className="truncate text-sm">{vehicle.manufacturer}</HudLabel>
      )}
    </div>
  </div>
);
