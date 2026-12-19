"use client";

import type { VehicleStatus } from "@sam-monorepo/domain";
import { HudIcon } from "../components/hud/HudIcon";
import { HudLabel } from "../components/hud/HudLabel";
import { HudIconName } from "../utils/hudIcons";

interface Props {
  readonly data: VehicleStatus;
}

export const ShipDataWidget = ({ data: { name, manufacturer } }: Props) => (
  <div className="flex min-h-0 flex-1 items-center gap-4">
    <HudIcon
      name={HudIconName.Ship}
      className="size-15 shrink-0 text-(--hud-accent)"
    />
    <div className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-2xl font-medium" title={name}>
        {name}
      </span>
      {manufacturer && (
        <HudLabel className="truncate text-sm" title={manufacturer}>
          {manufacturer}
        </HudLabel>
      )}
    </div>
  </div>
);
