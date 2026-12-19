"use client";

import type { DashboardWidgetType, WeaponsStatus } from "@sam-monorepo/domain";
import clsx from "clsx";
import { ControlPanel } from "../../controls/ControlPanel";
import { GameControlId } from "../../controls/gameControls";
import type { StateWidgetProps } from "../widgetDefinition";
import { formatWeaponName } from "./formatWeaponName";

/** In cells */
const CONTROL_ROW_HEIGHT = 0.82;

/** A lower widget has space only for the number of weapons and the controls */
const MINIMUM_HEIGHT_OF_LIST = 3;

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
  const controlRows = Math.min(
    Math.max(1, Math.floor((widget.height - 1) / 2)),
    Math.ceil(CONTROL_IDS.length / widget.width),
  );
  const shownWeapons = widget.height >= MINIMUM_HEIGHT_OF_LIST ? weapons : [];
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
        {shownWeapons.map((weapon) => (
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
            <span className="truncate" title={formatWeaponName(weapon.name)}>
              {formatWeaponName(weapon.name)}
            </span>
            {!weapon.is_powered && (
              <span className="ml-auto text-(--hud-caution)">NO POWER</span>
            )}
          </li>
        ))}
      </ul>

      <div
        className="flex shrink-0"
        style={{
          height: `calc(var(--hud-cell) * ${CONTROL_ROW_HEIGHT * controlRows})`,
        }}
      >
        <ControlPanel
          controlIds={CONTROL_IDS}
          isDisplayOnly={widget.is_display_only}
          columns={widget.width}
          rows={controlRows}
          height={CONTROL_ROW_HEIGHT * controlRows}
        />
      </div>
    </div>
  );
};
