"use client";

import { clampPercent } from "@/modules/game-mfd/utils/hudGeometry";
import type { HudTone } from "@/modules/game-mfd/utils/hudTones";
import { useId } from "react";
import styles from "../../components/hud/hud.module.css";
import { TONE_CLASS_NAMES } from "../../components/hud/toneClassNames";

/** Our own drawing: the right half of a generic ship from above */
const HALF_OUTLINE =
  "M200 64 209 92 215 128 221 152 241 174 301 226 322 240 327 270 306 274 262 262 250 266 255 302 248 326 228 331 221 309 213 303 208 320 200 322";

const MIRROR = "matrix(-1 0 0 1 400 0)";
const HALVES = [undefined, MIRROR] as const;

/** The upper edge and the height of the drawing */
const TOP = 60;
const HEIGHT = 280;

interface Props {
  /** Null: the game does not give the hull */
  readonly hullPercent: number | null;
  readonly tone: HudTone;
}

/** A ship from above that the hull fills, inside of an `<svg>` of 400 x 400 */
export const ShipOutline = ({ hullPercent, tone }: Props) => {
  const clipId = useId();

  return (
    <g
      className={TONE_CLASS_NAMES[tone]}
      transform="translate(200 200) scale(.74) translate(-200 -196)"
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            className={styles.animated}
            x="60"
            width="280"
            y={TOP}
            height={HEIGHT}
            style={{
              transform: `translateY(${HEIGHT * (1 - clampPercent(hullPercent) / 100)}px)`,
            }}
          />
        </clipPath>
      </defs>

      <g fill="var(--hud-track)">
        {HALVES.map((transform) => (
          <path
            key={transform ?? "right"}
            d={`${HALF_OUTLINE}Z`}
            transform={transform}
          />
        ))}
      </g>

      {/* The clip must not move with the mirror, thus it is on the group */}
      <g
        clipPath={`url(#${clipId})`}
        fill="color-mix(in oklab, var(--tone) 58%, var(--hud-background))"
      >
        {HALVES.map((transform) => (
          <path
            key={transform ?? "right"}
            d={`${HALF_OUTLINE}Z`}
            transform={transform}
          />
        ))}
      </g>

      <g
        fill="none"
        stroke="var(--tone)"
        strokeWidth="2.6"
        strokeLinejoin="round"
      >
        {HALVES.map((transform) => (
          <g key={transform ?? "right"} transform={transform}>
            <path d={HALF_OUTLINE} />
            <path
              stroke="var(--hud-background)"
              strokeWidth="3"
              d="M221 152 218 214 224 262 221 309M241 174 238 250 250 266M238 226 306 250M200 100 207 116 207 146 200 154M213 303 206 250 200 244"
            />
            <path d="M296 178V214M301 192V222M232 326V336M244 324V334" />
          </g>
        ))}
      </g>
    </g>
  );
};
