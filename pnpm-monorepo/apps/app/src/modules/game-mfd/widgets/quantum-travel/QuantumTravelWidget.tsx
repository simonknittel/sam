"use client";

import {
  GameQuantumTravelState,
  GaugeFieldId,
  type DashboardWidgetType,
} from "@sam-monorepo/domain";
import { useState } from "react";
import { HudKeyLabel } from "../../components/hud/HudKey";
import { HudLabel } from "../../components/hud/HudLabel";
import { HudRing } from "../../components/hud/HudRing";
import styles from "../../components/hud/hud.module.css";
import { ControlKey } from "../../controls/ControlKey";
import { GameControlId } from "../../controls/gameControls";
import { GaugeNumber } from "../../gauges/GaugeNumber";
import { useNumberGauge } from "../../gauges/useGauge";
import { NO_VALUE_TEXT } from "../../utils/formatHudNumber";
import { getPointOnCircle } from "../../utils/hudGeometry";
import type { VehicleData } from "../defineVehicleWidget";
import type { StateWidgetProps } from "../widgetDefinition";
import {
  getQuantumPhase,
  getTripProgress,
  type QuantumTripStart,
} from "./quantumPhase";

/**
 * The outer ring shows the spool, and the inner ring the calibration. During
 * the travel, the outer ring shows the progress of the trip.
 */
export const QuantumTravelWidget = ({
  widget,
  data: { vehicle },
}: StateWidgetProps<DashboardWidgetType.QuantumTravel, VehicleData>) => {
  const travel = vehicle.quantum_travel;
  const spool = useNumberGauge(GaugeFieldId.QuantumSpool);
  const calibration = useNumberGauge(GaugeFieldId.QuantumCalibration);

  /** The game does not give the length of the trip: the first value counts */
  const [tripStart, setTripStart] = useState<QuantumTripStart | null>(null);
  const isTraveling = travel?.state === GameQuantumTravelState.Traveling;
  if (isTraveling && tripStart === null && travel.distance_meters !== null)
    setTripStart({
      seconds: travel.time_to_arrival_seconds,
      meters: travel.distance_meters,
    });
  if (!isTraveling && tripStart !== null) setTripStart(null);

  if (!travel)
    return (
      <p className="grid min-h-0 flex-1 place-items-center text-center text-lg tracking-widest text-(--hud-dim)">
        NO QUANTUM DRIVE
      </p>
    );

  const phase =
    getQuantumPhase(travel, vehicle.master_mode, tripStart) ?? NO_VALUE_TEXT;
  const isCalibrated = travel.calibration >= 1;

  return (
    <div className="flex min-h-0 flex-1 items-stretch gap-3.5">
      <svg
        viewBox="0 0 200 200"
        className="h-full w-[46%] shrink-0"
        aria-hidden
      >
        {isTraveling ? <Streaks /> : <Reticle isCalibrated={isCalibrated} />}
        <HudRing
          radius={90}
          strokeWidth={10}
          percent={
            isTraveling ? getTripProgress(travel, tripStart) : spool.percent
          }
        />
        <HudRing
          radius={73}
          strokeWidth={6}
          percent={isTraveling ? 100 : calibration.percent}
        />
      </svg>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <HudLabel>DESTINATION</HudLabel>
          <span
            className="truncate text-2xl font-medium"
            title={travel.destination?.name}
          >
            {travel.destination?.name ??
              (isTraveling ? "UNMARKED" : NO_VALUE_TEXT)}
          </span>
        </div>

        <div className="flex justify-between gap-2">
          <div className="flex flex-col gap-1">
            <HudLabel>ETA</HudLabel>
            <GaugeNumber
              fieldId={GaugeFieldId.QuantumTimeToArrival}
              className="text-xl"
            />
          </div>
          <div className="flex flex-col items-end gap-1">
            <HudLabel>DISTANCE</HudLabel>
            <GaugeNumber
              fieldId={GaugeFieldId.QuantumDistance}
              className="text-xl"
            />
          </div>
        </div>

        {widget.is_display_only ? (
          <span className="text-xl font-semibold">{phase}</span>
        ) : (
          <div className="flex h-18">
            <ControlKey
              controlId={GameControlId.QuantumDrive}
              isDisplayOnly={false}
            >
              <HudKeyLabel className="text-lg">{phase}</HudKeyLabel>
            </ControlKey>
          </div>
        )}
      </div>
    </div>
  );
};

interface ReticleProps {
  readonly isCalibrated: boolean;
}

const Reticle = ({ isCalibrated }: ReticleProps) => (
  <g
    fill="none"
    stroke={isCalibrated ? "var(--hud-accent)" : "var(--hud-line)"}
    strokeWidth="3"
  >
    <path d="M100 68 132 100 100 132 68 100Z" />
    <path
      d="M100 88 112 100 100 112 88 100Z"
      fill={isCalibrated ? "var(--hud-accent)" : "none"}
    />
  </g>
);

const STREAK_COUNT = 16;
const STREAK_DEGREES = 22.5;
const CENTER = { centerX: 100, centerY: 100 };

/** Stars that pass during the travel. Each one starts at another time. */
const STREAKS = Array.from({ length: STREAK_COUNT }, (_, index) => {
  const start = getPointOnCircle(
    { ...CENTER, radius: 16 },
    index * STREAK_DEGREES,
  );
  const end = getPointOnCircle(
    { ...CENTER, radius: 62 },
    index * STREAK_DEGREES,
  );

  return {
    path: `M${start.x} ${start.y}L${end.x} ${end.y}`,
    animationDelay: `${-((index * 37) % 90) / 100}s`,
  };
});

const Streaks = () => (
  <g stroke="var(--hud-accent)" strokeWidth="3">
    {STREAKS.map(({ path, animationDelay }) => (
      <path
        key={path}
        className={styles.streak}
        d={path}
        style={{ animationDelay }}
      />
    ))}
  </g>
);
