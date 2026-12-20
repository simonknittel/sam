"use client";

import { formatShard } from "@/modules/log-analyzer/utils/formatShard";
import {
  GameSessionState,
  GaugeFieldId,
  isOutsideOfUniverse,
  type DashboardWidgetType,
  type GameSessionValue,
} from "@sam-monorepo/domain";
import { HudLabel } from "../components/hud/HudLabel";
import { GaugeReadout } from "../gauges/GaugeReadout";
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
  data,
}: StateWidgetProps<DashboardWidgetType.Game, GameSessionValue>) => {
  const sessionText = getSessionText(data.state);
  const debug = isOutsideOfUniverse(data.state) ? null : data.debug;

  if (!debug)
    return (
      <div className="flex min-h-0 flex-1 items-center text-2xl font-medium">
        {sessionText}
      </div>
    );

  const { shard } = debug;

  return (
    <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
      {FIELD_IDS.map((fieldId) => (
        <GaugeReadout key={fieldId} fieldId={fieldId} className="shrink-0" />
      ))}

      {shard && (
        <div className="flex min-w-0 flex-col gap-1" title={shard}>
          <span className="truncate text-2xl leading-none font-medium">
            {formatShard(shard) ?? shard}
          </span>
          <HudLabel>SHARD</HudLabel>
        </div>
      )}
    </div>
  );
};
