"use client";

import { GaugeFieldId, type DashboardWidgetType } from "@sam-monorepo/domain";
import clsx from "clsx";
import styles from "../components/hud/hud.module.css";
import { HudKeyLabel } from "../components/hud/HudKey";
import { ControlKey } from "../controls/ControlKey";
import { ControlPanel } from "../controls/ControlPanel";
import {
  ControlPosition,
  GAME_CONTROLS,
  GameControlId,
} from "../controls/gameControls";
import { useGameControl } from "../controls/useGameControl";
import { useGauge } from "../gauges/useGauge";
import { usePlayerStatusState } from "../runtime/usePlayerStatusState";
import { NO_VALUE_TEXT } from "../utils/formatHudNumber";
import type { WidgetOfType } from "./widgetDefinition";

/** Only some ships have them */
const OTHER_CONTROL_IDS = [GameControlId.Vtol, GameControlId.Transformation];

const MINIMUM_WIDTH_SIDE_BY_SIDE = 4;

/** The other controls below the landing gear get this part of the height */
const OTHER_CONTROLS_HEIGHT = 0.38;

interface Props {
  readonly widget: WidgetOfType<DashboardWidgetType.Configuration>;
}

/** The landing gear as a drawing with moving legs, and the other moving parts */
export const ConfigurationWidget = ({ widget }: Props) => {
  const state = usePlayerStatusState();
  const { control, positionText } = useGameControl(GameControlId.LandingGear);
  const isLanded = useGauge(GaugeFieldId.Landed).value === true;

  const otherControlIds = OTHER_CONTROL_IDS.filter(
    (controlId) => state && GAME_CONTROLS[controlId].read(state) !== null,
  );
  const isSideBySide = widget.width >= MINIMUM_WIDTH_SIDE_BY_SIDE;
  const hasSpaceForOthers = isSideBySide || widget.height > 1;

  return (
    <div
      className={clsx("flex min-w-0 flex-1 gap-2", {
        "flex-col": !isSideBySide,
      })}
    >
      <div className="flex min-h-0 min-w-0 flex-[1.6]">
        <ControlKey
          controlId={GameControlId.LandingGear}
          isDisplayOnly={widget.is_display_only}
          label={widget.label}
        >
          <span className="flex size-full min-h-0 flex-col items-center justify-center gap-1 px-3 pt-4 pb-2">
            <GearDrawing />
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

      {hasSpaceForOthers && otherControlIds.length > 0 && (
        <ControlPanel
          controlIds={otherControlIds}
          isDisplayOnly={widget.is_display_only}
          columns={otherControlIds.length}
          rows={1}
          height={widget.height * (isSideBySide ? 1 : OTHER_CONTROLS_HEIGHT)}
        />
      )}
    </div>
  );
};

/** How far the legs are out, as a part of their length */
const getLegPosition = (position: ControlPosition | null) => {
  switch (position) {
    case ControlPosition.On:
      return 1;
    case ControlPosition.Moving:
      return 0.5;
    case ControlPosition.Off:
    case null:
      return 0;
    default:
      throw new Error(`Unknown position: ${position satisfies never}`);
  }
};

const LEG_LENGTH = 40;

const GearDrawing = () => {
  const { reading } = useGameControl(GameControlId.LandingGear);
  const offset = LEG_LENGTH * (getLegPosition(reading?.position ?? null) - 1);

  return (
    <svg viewBox="0 0 160 92" className="min-h-0 w-full flex-1" aria-hidden>
      <path
        className={styles.animated}
        fill="var(--hud-accent)"
        d="M38 40H44V74H50V80H32V74H38ZM116 40H122V74H128V80H110V74H116ZM77 40H83V74H89V80H71V74H77Z"
        style={{ transform: `translateY(${offset}px)` }}
      />
      {/* The body covers the legs that are in */}
      <path
        fill="var(--hud-key)"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
        d="M4 34 52 24 66 8H94L108 24 156 34 108 50H52Z"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        d="M66 8 72 24H88L94 8M52 24H108M52 50 60 24M108 50 100 24"
      />
      <path
        stroke="var(--hud-line)"
        strokeWidth="2"
        strokeDasharray="5 5"
        d="M8 84H152"
      />
    </svg>
  );
};
