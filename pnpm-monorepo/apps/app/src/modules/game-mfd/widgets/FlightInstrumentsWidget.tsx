"use client";

import { GaugeFieldId } from "@sam-monorepo/domain";
import { HudLabel } from "../components/hud/HudLabel";
import { HudTape, HudTapeSide } from "../components/hud/HudTape";
import { GaugeNumber } from "../gauges/GaugeNumber";
import { useNumberGauge } from "../gauges/useGauge";

/** A smaller vertical speed shows no direction, in m/s */
const LEVEL_VERTICAL_SPEED = 1;

/** The speed and the altitude as tapes, the vertical speed between them */
export const FlightInstrumentsWidget = () => {
  const speed = useNumberGauge(GaugeFieldId.Speed).value;
  const altitude = useNumberGauge(GaugeFieldId.AltitudeAboveSeaLevel).value;
  const verticalSpeed = useNumberGauge(GaugeFieldId.VerticalSpeed).value ?? 0;
  const isLevel = Math.abs(verticalSpeed) < LEVEL_VERTICAL_SPEED;

  return (
    <div className="flex min-h-0 flex-1 gap-1.5">
      <div className="flex min-w-0 flex-[1.15] flex-col">
        <HudLabel>SPEED KM/H</HudLabel>
        <HudTape
          value={speed}
          side={HudTapeSide.Left}
          step={20}
          majorStep={100}
          scale={0.62}
          minimum={0}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 text-center">
        <div className="flex flex-col items-center gap-1">
          <svg viewBox="0 0 40 30" className="h-7.5" aria-hidden>
            <path
              d="M20 3 36 27H4Z"
              fill={isLevel ? "var(--hud-faint)" : "var(--hud-accent)"}
              transform={verticalSpeed < 0 ? "rotate(180 20 15)" : undefined}
            />
          </svg>
          <GaugeNumber
            fieldId={GaugeFieldId.VerticalSpeed}
            hasSign
            hasUnit={false}
            className="text-2xl"
          />
          <HudLabel>VS M/S</HudLabel>
        </div>
        <div className="flex flex-col items-center gap-1">
          <GaugeNumber
            fieldId={GaugeFieldId.AltitudeAboveGround}
            className="text-xl"
          />
          <HudLabel>GROUND</HudLabel>
        </div>
      </div>

      <div className="flex min-w-0 flex-[1.15] flex-col text-right">
        <HudLabel>ALT M</HudLabel>
        <HudTape
          value={altitude}
          side={HudTapeSide.Right}
          step={50}
          majorStep={250}
          scale={0.25}
        />
      </div>
    </div>
  );
};
