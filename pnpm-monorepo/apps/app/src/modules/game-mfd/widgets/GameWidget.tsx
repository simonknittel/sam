"use client";

import {
  GameSessionState,
  GaugeFieldId,
  isOutsideOfUniverse,
  type DashboardWidgetType,
  type GameSessionValue,
} from "@sam-monorepo/domain";
import { HudLabel } from "../components/hud/HudLabel";
import { GaugeNumber } from "../gauges/GaugeNumber";
import { GAUGE_PRESENTATIONS } from "../gauges/gaugePresentations";
import type { StateWidgetProps } from "./widgetDefinition";

const FIELD_IDS = [
  GaugeFieldId.Ping,
  GaugeFieldId.ServerFrameRate,
  GaugeFieldId.FrameRate,
];

const getSessionText = (state: GameSessionState) => {
  switch (state) {
    case GameSessionState.FrontEnd:
      return "MAIN MENU";
    case GameSessionState.Loading:
      return "LOADING";
    case GameSessionState.InGame:
      return "IN GAME";
    default:
      return null;
  }
};

/**
 * Without the debug info of the game, only the state of the game. Also outside
 * of the universe: the game has no shard there.
 */
export const GameWidget = ({
  widget,
  data,
}: StateWidgetProps<DashboardWidgetType.Game, GameSessionValue>) => {
  const sessionText = getSessionText(data.state);
  const debug = isOutsideOfUniverse(data.state) ? null : data.debug;

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-3">
      {(widget.height > 1 || !debug) && sessionText && (
        <span className="text-2xl font-medium">{sessionText}</span>
      )}

      {debug && (
        <div className="flex items-baseline justify-between gap-3">
          {FIELD_IDS.map((fieldId) => (
            <span key={fieldId} className="flex items-baseline gap-2">
              <GaugeNumber fieldId={fieldId} className="text-2xl" />
              <HudLabel>{GAUGE_PRESENTATIONS[fieldId].label}</HudLabel>
            </span>
          ))}
        </div>
      )}

      {widget.height > 1 && debug?.shard && (
        <HudLabel className="truncate text-sm" title={debug.shard}>
          {debug.shard}
        </HudLabel>
      )}
    </div>
  );
};
