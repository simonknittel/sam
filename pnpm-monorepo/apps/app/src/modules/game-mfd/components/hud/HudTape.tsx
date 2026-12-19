"use client";

import { useAnimatedNumber } from "@/modules/game-mfd/hooks/useAnimatedNumber";
import { formatHudNumber } from "@/modules/game-mfd/utils/formatHudNumber";

export enum HudTapeSide {
  Left = "left",
  Right = "right",
}

const WIDTH = 104;
const HEIGHT = 230;
const CENTER = HEIGHT / 2;
/** The box of the value covers the ticks near the center */
const BOX_HALF_HEIGHT = 26;
const EDGE = 8;

interface Props {
  /** Null: the game does not give the value */
  readonly value: number | null;
  readonly side: HudTapeSide;
  /** The distance of two ticks, in the unit of the value */
  readonly step: number;
  /** Each tick of this multiple has a number */
  readonly majorStep: number;
  /** The length of one unit of the value in the drawing */
  readonly scale: number;
  readonly minimum?: number;
}

/** A scale that moves behind a box with the value, for example the speed */
export const HudTape = ({
  value,
  side,
  step,
  majorStep,
  scale,
  minimum = -Infinity,
}: Props) => {
  const shownValue = useAnimatedNumber(value, { fractionDigits: 1 });
  const isLeft = side === HudTapeSide.Left;

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio={isLeft ? "xMinYMid meet" : "xMaxYMid meet"}
      className="min-h-0 w-full flex-1"
      aria-hidden
    >
      {shownValue !== null &&
        listTicks(shownValue, step, scale, minimum).map((tick) => {
          const y = CENTER - (tick - shownValue) * scale;
          const isMajor = tick % majorStep === 0;
          const length = isMajor ? 26 : 12;

          return (
            <g key={tick} opacity={1 - Math.abs(y - CENTER) / (CENTER * 1.2)}>
              <path
                d={isLeft ? `M${WIDTH - length} ${y}H102` : `M2 ${y}H${length}`}
                stroke="var(--hud-line)"
                strokeWidth="2"
              />
              {isMajor && (
                <text
                  x={isLeft ? 70 : 34}
                  y={y + 6}
                  textAnchor={isLeft ? "end" : "start"}
                  fontSize="17"
                  className="text-(--hud-dim)"
                >
                  {formatTapeNumber(tick)}
                </text>
              )}
            </g>
          );
        })}

      <path
        d={
          isLeft ? "M2 93H84L102 115 84 137H2Z" : "M102 93H20L2 115 20 137H102Z"
        }
        fill="var(--hud-background)"
        stroke="var(--hud-accent)"
        strokeWidth="2"
      />
      <text
        x={isLeft ? 44 : 60}
        y="124.5"
        textAnchor="middle"
        fontSize="28"
        fontWeight="500"
      >
        {formatTapeNumber(shownValue)}
      </text>
    </svg>
  );
};

const listTicks = (
  value: number,
  step: number,
  scale: number,
  minimum: number,
) => {
  const range = CENTER / scale;
  const first = Math.ceil(Math.max(value - range, minimum) / step) * step;
  const count = Math.max(0, Math.floor((value + range - first) / step) + 1);

  return Array.from(
    { length: count },
    (_, index) => first + index * step,
  ).filter((tick) => {
    const distance = Math.abs(tick - value) * scale;
    return distance >= BOX_HALF_HEIGHT && distance <= CENTER - EDGE;
  });
};

const THOUSAND = 1_000;

/** The box has space for 5 characters, for example "9,999", "12.3k", "170k" */
const formatTapeNumber = (value: number | null) => {
  if (value === null || Math.abs(value) < 10 * THOUSAND)
    return formatHudNumber(value);
  if (Math.abs(value) < 1_000 * THOUSAND)
    return `${formatHudNumber(value / THOUSAND, Math.abs(value) < 100 * THOUSAND ? 1 : 0)}k`;
  return `${formatHudNumber(value / THOUSAND / THOUSAND, 1)}M`;
};
