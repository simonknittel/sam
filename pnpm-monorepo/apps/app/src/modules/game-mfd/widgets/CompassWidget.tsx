"use client";

import { GaugeFieldId, type DashboardWidgetType } from "@sam-monorepo/domain";
import { useNumberGauge } from "../gauges/useGauge";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { NO_VALUE_TEXT } from "../utils/formatHudNumber";
import type { VehicleData } from "./defineVehicleWidget";
import type { StateWidgetProps } from "./widgetDefinition";

const FULL_TURN = 360;
const TICK_DEGREES = 5;
const MAJOR_TICK_DEGREES = 15;

/** The drawing has this height, and 100 for each column of the widget */
const HEIGHT = 80;
const WIDTH_OF_COLUMN = 100;
const LENGTH_OF_DEGREE = 5.2;
const BOX_HALF_WIDTH = 44;

const CARDINAL_POINTS: ReadonlyMap<number, string> = new Map([
  [0, "N"],
  [90, "E"],
  [180, "S"],
  [270, "W"],
]);

const toHeading = (degrees: number) =>
  ((degrees % FULL_TURN) + FULL_TURN) % FULL_TURN;

/** For example "007" */
const formatHeading = (degrees: number) =>
  String(Math.round(toHeading(degrees)) % FULL_TURN).padStart(3, "0");

export const CompassWidget = ({
  widget,
}: StateWidgetProps<DashboardWidgetType.Compass, VehicleData>) => {
  const { value } = useNumberGauge(GaugeFieldId.Heading);
  const heading = useAnimatedNumber(value, {
    fractionDigits: 1,
    period: FULL_TURN,
  });

  const width = (widget.width / widget.height) * WIDTH_OF_COLUMN;
  const center = width / 2;
  const range = center / LENGTH_OF_DEGREE;
  const firstTick =
    heading === null
      ? 0
      : Math.ceil((heading - range) / TICK_DEGREES) * TICK_DEGREES;
  const ticks =
    heading === null
      ? []
      : Array.from(
          { length: Math.floor((2 * range) / TICK_DEGREES) },
          (_, index) => firstTick + index * TICK_DEGREES,
        );

  return (
    <svg
      viewBox={`0 0 ${width} ${HEIGHT}`}
      className="min-h-0 w-full flex-1"
      role="img"
      aria-label={`Heading ${value === null ? "unknown" : formatHeading(value)}`}
    >
      {heading !== null &&
        ticks.map((tick) => {
          const x = center + (tick - heading) * LENGTH_OF_DEGREE;
          const degrees = toHeading(tick);
          const isMajor = degrees % MAJOR_TICK_DEGREES === 0;
          const cardinalPoint = CARDINAL_POINTS.get(degrees);
          const isVisible = Math.abs(x - center) > BOX_HALF_WIDTH + 26;

          return (
            <g key={tick} opacity={1 - Math.abs(x - center) / (center * 1.18)}>
              <path
                d={`M${x} ${isMajor ? 50 : 57}V64`}
                stroke="var(--hud-line)"
                strokeWidth="2"
              />
              {isMajor && isVisible && (
                <text
                  x={x}
                  y="36"
                  fontSize={cardinalPoint ? 25 : 19}
                  textAnchor="middle"
                  className={cardinalPoint ? undefined : "text-(--hud-dim)"}
                >
                  {cardinalPoint ?? formatHeading(degrees)}
                </text>
              )}
            </g>
          );
        })}

      <path
        d={`M${center} 80 ${center - 12} 66H${center + 12}Z`}
        fill="var(--hud-accent)"
      />
      <path
        d={`M${center - BOX_HALF_WIDTH} 2H${center + BOX_HALF_WIDTH}V42H${center - BOX_HALF_WIDTH}Z`}
        fill="var(--hud-background)"
        stroke="var(--hud-accent)"
        strokeWidth="2"
      />
      <text
        x={center}
        y="32"
        fontSize="29"
        fontWeight="500"
        textAnchor="middle"
      >
        {heading === null ? NO_VALUE_TEXT : formatHeading(heading)}
      </text>
    </svg>
  );
};
