"use client";

import type { DashboardWidgetType, WeaponsStatus } from "@sam-monorepo/domain";
import clsx from "clsx";
import { ControlPanel } from "../../controls/ControlPanel";
import { GameControlId } from "../../controls/gameControls";
import { formatEntityName } from "../../utils/formatEntityName";
import type { StateWidgetProps } from "../widgetDefinition";

const CONTROL_IDS = [
  GameControlId.FreeGimbals,
  GameControlId.StaggeredFire,
  GameControlId.PrecisionLines,
  GameControlId.SinglePip,
  GameControlId.LagPips,
  GameControlId.FadingPips,
  GameControlId.MagnifiedWeaponUi,
];

/** The weapons of the active preset, and the settings of the weapons */
export const WeaponsWidget = ({
  widget,
  data: { weapons, preset_name },
}: StateWidgetProps<DashboardWidgetType.Weapons, WeaponsStatus>) => {
  const readyCount = weapons.filter((weapon) => weapon.is_ready).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="shrink-0 text-lg font-medium tabular-nums">
          {readyCount}
          <span className="text-(--hud-dim)">/{weapons.length} READY</span>
        </span>
        {preset_name && (
          <span className="truncate text-base" title={preset_name}>
            {preset_name}
          </span>
        )}
      </div>

      {/* A weapon without space goes into the next column, which is outside: no weapon is cut */}
      <ul className="flex min-h-0 flex-1 flex-col flex-wrap gap-1 overflow-hidden">
        {weapons.map((weapon) => (
          <li
            key={weapon.name}
            className={clsx("flex w-full items-center gap-2 text-sm", {
              "text-(--hud-dim)": !weapon.is_in_preset,
            })}
          >
            <span
              className={clsx("size-2.5 shrink-0 border", {
                "border-(--hud-accent) bg-(--hud-accent)": weapon.is_ready,
                "border-(--hud-line)": !weapon.is_ready,
              })}
            />
            <span className="truncate" title={formatEntityName(weapon.name)}>
              {formatEntityName(weapon.name)}
            </span>
            {!weapon.is_powered && (
              <span className="ml-auto text-(--hud-caution)">NO POWER</span>
            )}
          </li>
        ))}
      </ul>

      <div className="flex h-41 shrink-0">
        <ControlPanel
          controlIds={CONTROL_IDS}
          isDisplayOnly={widget.is_display_only}
          columns={4}
          hasLowKeys
        />
      </div>
    </div>
  );
};
