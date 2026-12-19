"use client";

import {
  getShipRatioSeverity,
  LiveStatusSeverity,
} from "@/modules/events/utils/lineupLiveStatus";
import {
  GameMasterMode,
  GaugeFieldId,
  type DashboardWidgetType,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import { HudArc } from "../../components/hud/HudArc";
import { HudLamp, HudLampLevel } from "../../components/hud/HudLamp";
import { HudSvgNumber } from "../../components/hud/HudSvgNumber";
import { ControlKey } from "../../controls/ControlKey";
import { GameControlId } from "../../controls/gameControls";
import { GaugeReadout } from "../../gauges/GaugeReadout";
import { getSeverityTone } from "../../gauges/gaugeTones";
import { useNumberGauge } from "../../gauges/useGauge";
import type { VehicleData } from "../defineVehicleWidget";
import type { StateWidgetProps } from "../widgetDefinition";
import { getShieldFaces } from "./shieldFaces";
import { ShipOutline } from "./ShipOutline";

/** With this difference of the sides, there is space next to the drawing */
const MINIMUM_WIDTH_WITH_COLUMNS = 5;

/** Four sides without a value for a ship whose shields are down */
const NO_FACES = [null, null, null, null] as const;

/** The ship from above, one arc for each shield face, and both totals */
export const ShieldsAndHullWidget = ({
  widget,
  data: { vehicle },
}: StateWidgetProps<DashboardWidgetType.ShieldsAndHull, VehicleData>) => {
  const hasColumns =
    widget.width >= MINIMUM_WIDTH_WITH_COLUMNS && widget.width > widget.height;
  const shieldProblem = getShieldProblem(vehicle);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ShieldDrawing vehicle={vehicle} />

      {hasColumns ? (
        <>
          <GaugeReadout
            fieldId={GaugeFieldId.Shields}
            className="absolute top-2 left-0"
            numberClassName="text-5xl"
          />
          <GaugeReadout
            fieldId={GaugeFieldId.Hull}
            className="absolute top-2 right-0 items-end"
            numberClassName="text-5xl"
          />
        </>
      ) : (
        <div className="flex justify-between">
          <GaugeReadout fieldId={GaugeFieldId.Shields} />
          <GaugeReadout fieldId={GaugeFieldId.Hull} className="items-end" />
        </div>
      )}

      {hasColumns && !widget.is_display_only && (
        <div className="absolute bottom-0 left-0 flex h-20 w-24">
          <ControlKey
            controlId={GameControlId.PowerShields}
            isDisplayOnly={false}
          />
        </div>
      )}

      {shieldProblem && (
        <HudLamp
          level={HudLampLevel.Caution}
          className="absolute right-0 bottom-0 px-2 py-1.5"
        >
          {shieldProblem}
        </HudLamp>
      )}
    </div>
  );
};

const getShieldProblem = ({ shields, power, master_mode }: VehicleStatus) => {
  if (shields === null)
    return master_mode?.mode === GameMasterMode.Navigation
      ? "DOWN IN NAV"
      : "NO SHIELDS";

  return power && !power.shields ? "SHIELDS OFF" : null;
};

interface ShieldDrawingProps {
  readonly vehicle: VehicleStatus;
}

const ShieldDrawing = ({ vehicle }: ShieldDrawingProps) => {
  const hull = useNumberGauge(GaugeFieldId.Hull);

  const ratios = vehicle.shields?.faces ?? NO_FACES;
  const faces = getShieldFaces(ratios.length);
  const isSupported = faces.length === ratios.length;

  return (
    <svg
      viewBox="12 12 376 376"
      className="min-h-0 w-full flex-1"
      role="img"
      aria-label="Shields and hull"
    >
      {faces.map((face, index) => {
        const ratio = isSupported
          ? (ratios[index] ?? null)
          : (vehicle.shields?.total ?? null);
        const percent = ratio === null ? null : ratio * 100;
        const tone = getSeverityTone(
          ratio === null
            ? LiveStatusSeverity.None
            : getShipRatioSeverity(ratio),
        );

        return (
          <g key={face.name}>
            <HudArc
              centerX={200}
              centerY={200}
              radius={167}
              startDegrees={face.startDegrees}
              endDegrees={face.endDegrees}
              strokeWidth={19}
              percent={percent}
              tone={tone}
              // Each segment has approximately the same length on each arc
              segments={Math.round((face.endDegrees - face.startDegrees) / 6)}
              isCentered
              hasGlow
            />
            {percent !== null && (
              <HudSvgNumber
                value={percent}
                tone={tone}
                x={face.textX}
                y={face.textY}
                fontSize={27}
              />
            )}
          </g>
        );
      })}

      <ShipOutline hullPercent={hull.percent} tone={hull.tone} />
    </svg>
  );
};
