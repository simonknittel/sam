import { clampPercent, getArcPath } from "@/modules/game-mfd/utils/hudGeometry";
import { HudTone } from "@/modules/game-mfd/utils/hudTones";
import styles from "./hud.module.css";
import { TONE_CLASS_NAMES } from "./toneClassNames";

interface Props {
  readonly centerX: number;
  readonly centerY: number;
  readonly radius: number;
  readonly startDegrees: number;
  readonly endDegrees: number;
  readonly strokeWidth: number;
  /** Null: the game does not give the value */
  readonly percent: number | null;
  readonly tone?: HudTone;
  readonly segments: number;
  /** The value shrinks to the center of the arc, not to its start */
  readonly isCentered?: boolean;
  /** A thin second line outside of the arc, and a light around the value */
  readonly hasGlow?: boolean;
}

/** An arc of segments, inside of an `<svg>` */
export const HudArc = ({
  centerX,
  centerY,
  radius,
  startDegrees,
  endDegrees,
  strokeWidth,
  percent,
  tone = HudTone.Accent,
  segments,
  isCentered = false,
  hasGlow = false,
}: Props) => {
  const getPath = (distance: number) =>
    getArcPath(
      { centerX, centerY, radius: radius + distance },
      startDegrees,
      endDegrees,
    );

  const value = clampPercent(percent);
  // The dashes: no line, the gap before the value, the value, the rest
  const strokeDasharray = isCentered
    ? `0 ${50 - value / 2} ${value} 100`
    : `0 0 ${value} 100`;
  const segment = 100 / segments;
  const gap = segment * SEGMENT_GAP;

  return (
    <g className={TONE_CLASS_NAMES[tone]} fill="none">
      <path
        d={getPath(0)}
        stroke="var(--hud-track)"
        strokeWidth={strokeWidth}
      />
      {hasGlow && (
        <>
          <path
            d={getPath(strokeWidth * 0.85)}
            stroke="var(--hud-faint)"
            strokeWidth={strokeWidth * 0.1}
          />
          <path
            className={styles.animated}
            d={getPath(strokeWidth * 0.85)}
            stroke="var(--tone)"
            strokeWidth={strokeWidth * 0.13}
            pathLength="100"
            style={{ strokeDasharray }}
          />
          <path
            className={styles.animated}
            d={getPath(strokeWidth * 0.1)}
            stroke="var(--tone)"
            strokeWidth={strokeWidth * 2.1}
            pathLength="100"
            opacity="0.13"
            style={{ strokeDasharray }}
          />
        </>
      )}
      <path
        className={styles.animated}
        d={getPath(0)}
        stroke="var(--tone)"
        strokeWidth={strokeWidth}
        pathLength="100"
        style={{ strokeDasharray }}
      />
      {/* The gaps between the segments */}
      <path
        d={getPath(0)}
        stroke="var(--hud-background)"
        strokeWidth={strokeWidth + 1}
        pathLength="100"
        strokeDasharray={`${gap} ${segment - gap}`}
        strokeDashoffset={gap / 2 - segment}
      />
    </g>
  );
};

/** As a part of a segment */
const SEGMENT_GAP = 0.18;
