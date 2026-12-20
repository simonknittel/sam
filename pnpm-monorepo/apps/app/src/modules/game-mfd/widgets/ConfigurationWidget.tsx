"use client";

import { GaugeFieldId, type DashboardWidgetType } from "@sam-monorepo/domain";
import { HudIcon } from "../components/hud/HudIcon";
import { HudKeyLabel } from "../components/hud/HudKey";
import { ControlKey } from "../controls/ControlKey";
import { ControlPanel } from "../controls/ControlPanel";
import { GAME_CONTROLS, GameControlId } from "../controls/gameControls";
import { useGameControl } from "../controls/useGameControl";
import { useGauge } from "../gauges/useGauge";
import { usePlayerStatusState } from "../runtime/usePlayerStatusState";
import { NO_VALUE_TEXT } from "../utils/formatHudNumber";
import type { WidgetOfType } from "./widgetDefinition";

/** Only some ships have them */
const OTHER_CONTROL_IDS = [GameControlId.Vtol, GameControlId.Transformation];

interface Props {
  readonly widget: WidgetOfType<DashboardWidgetType.Configuration>;
}

/** The landing gear, and below it the other moving parts of the ship */
export const ConfigurationWidget = ({ widget }: Props) => {
  const state = usePlayerStatusState();
  const { control, positionText } = useGameControl(GameControlId.LandingGear);
  const isLanded = useGauge(GaugeFieldId.Landed).value === true;

  const otherControlIds = OTHER_CONTROL_IDS.filter(
    (controlId) => state && GAME_CONTROLS[controlId].read(state) !== null,
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="flex min-h-0 min-w-0 flex-[1.6]">
        <ControlKey
          controlId={GameControlId.LandingGear}
          isDisplayOnly={widget.is_display_only}
          label={widget.label}
        >
          <span className="flex max-w-full min-w-0 flex-col items-center gap-2">
            <HudIcon name={control.icon} className="size-13" />
            <HudKeyLabel className="text-base">
              {widget.label ?? control.label}{" "}
              <span className="text-(--hud-dim)">
                {positionText ?? NO_VALUE_TEXT}
                {isLanded && " · LANDED"}
              </span>
            </HudKeyLabel>
          </span>
        </ControlKey>
      </div>

      {otherControlIds.length > 0 && (
        <ControlPanel
          controlIds={otherControlIds}
          isDisplayOnly={widget.is_display_only}
          columns={otherControlIds.length}
          hasLowKeys
        />
      )}
    </div>
  );
};
