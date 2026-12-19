"use client";

import { GaugeFieldId, type VehicleStatus } from "@sam-monorepo/domain";
import clsx from "clsx";
import { HudLabel } from "../components/hud/HudLabel";
import styles from "../components/hud/hud.module.css";
import { TONE_CLASS_NAMES } from "../components/hud/toneClassNames";
import { GaugeNumber } from "../gauges/GaugeNumber";
import { useNumberGauge } from "../gauges/useGauge";
import { clampPercent } from "../utils/hudGeometry";
import type { VehicleData } from "./defineVehicleWidget";

const CHEVRONS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** A chevron lights when a third of its part of the reserves is there */
const CHEVRON_PERCENT = 10;
const CHEVRON_THRESHOLD_PERCENT = 3;

const ACTIVE_OUTPUT = 0.6;
const FULL_RESERVES = 0.99;

/** The phases of StarDeck, from the same values */
const getBoostPhase = ({
  is_critical,
  is_engaged,
  output,
  reserves,
}: VehicleStatus["boost"]) => {
  if (is_critical) return "LOW";
  if (is_engaged) return output < ACTIVE_OUTPUT ? "SPOOL" : "ACTIVE";
  return reserves < FULL_RESERVES ? "CHARGE" : "READY";
};

interface Props {
  readonly data: VehicleData;
}

/** The reserves as chevrons, and the thrust as the bar next to them */
export const BoostWidget = ({ data: { vehicle } }: Props) => {
  const reserves = useNumberGauge(GaugeFieldId.BoostReserves);

  return (
    <div
      className={clsx(
        TONE_CLASS_NAMES[reserves.tone],
        "flex min-h-0 flex-1 items-center gap-3",
      )}
    >
      <svg
        viewBox="0 0 92 120"
        className="h-full min-h-0 w-auto shrink"
        aria-hidden
      >
        {CHEVRONS.map((index) => {
          const y = 114 - index * 11.4;
          const isLit =
            (reserves.percent ?? 0) >
            index * CHEVRON_PERCENT + CHEVRON_THRESHOLD_PERCENT;

          return (
            <path
              key={index}
              d={`M4 ${y}L38 ${y - 14} 72 ${y}V${y + 7}L38 ${y - 7} 4 ${y + 7}Z`}
              fill={isLit ? "var(--tone)" : "var(--hud-track)"}
            />
          );
        })}

        <rect x="84" y="4" width="7" height="114" fill="var(--hud-track)" />
        <rect
          className={styles.animated}
          x="84"
          y="4"
          width="7"
          height="114"
          fill="var(--hud-ink)"
          style={{
            transformOrigin: "84px 118px",
            transform: `scaleY(${clampPercent(vehicle.boost.output * 100) / 100})`,
          }}
        />
      </svg>

      <div className="flex min-w-0 flex-col gap-1.5">
        <GaugeNumber
          fieldId={GaugeFieldId.BoostReserves}
          className="text-4xl"
        />
        <HudLabel
          className={clsx("text-base font-medium", {
            "text-(--tone)": vehicle.boost.is_critical,
          })}
        >
          {getBoostPhase(vehicle.boost)}
        </HudLabel>
      </div>
    </div>
  );
};
