"use client";

import { GaugeFieldId } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useNumberGauge } from "../gauges/useGauge";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { NO_VALUE_TEXT } from "../utils/formatHudNumber";

const FULL_TURN = 360;
const TICK_DEGREES = 5;
const MAJOR_TICK_DEGREES = 15;

const HEIGHT = 80;
const WIDTH = 800;
const CENTER = WIDTH / 2;
const LENGTH_OF_DEGREE = 5.2;
/** How many degrees the tape shows on each side of the heading */
const RANGE = CENTER / LENGTH_OF_DEGREE;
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

export const CompassWidget = () => {
  const { value } = useNumberGauge(GaugeFieldId.Heading);
  const heading = useAnimatedNumber(value, {
    fractionDigits: 1,
    period: FULL_TURN,
  });

  const firstTick =
    heading === null
      ? 0
      : Math.ceil((heading - RANGE) / TICK_DEGREES) * TICK_DEGREES;
  const ticks =
    heading === null
      ? []
      : Array.from(
          { length: Math.floor((2 * RANGE) / TICK_DEGREES) },
          (_, index) => firstTick + index * TICK_DEGREES,
        );

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="min-h-0 w-full flex-1"
      role="img"
      aria-label={`Heading ${value === null ? "unknown" : formatHeading(value)}`}
    >
      {heading !== null &&
        ticks.map((tick) => {
          const x = CENTER + (tick - heading) * LENGTH_OF_DEGREE;
          const degrees = toHeading(tick);
          const isMajor = degrees % MAJOR_TICK_DEGREES === 0;
          const cardinalPoint = CARDINAL_POINTS.get(degrees);
          const isVisible = Math.abs(x - CENTER) > BOX_HALF_WIDTH + 26;

          return (
            <g key={tick} opacity={1 - Math.abs(x - CENTER) / (CENTER * 1.18)}>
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
                  className={clsx({ "text-(--hud-dim)": !cardinalPoint })}
                >
                  {cardinalPoint ?? formatHeading(degrees)}
                </text>
              )}
            </g>
          );
        })}

      <path
        d={`M${CENTER} 80 ${CENTER - 12} 66H${CENTER + 12}Z`}
        fill="var(--hud-accent)"
      />
      <path
        d={`M${CENTER - BOX_HALF_WIDTH} 2H${CENTER + BOX_HALF_WIDTH}V42H${CENTER - BOX_HALF_WIDTH}Z`}
        fill="var(--hud-background)"
        stroke="var(--hud-accent)"
        strokeWidth="2"
      />
      <text
        x={CENTER}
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
