import { clampPercent } from "@/modules/game-mfd/utils/hudGeometry";
import { HudTone } from "@/modules/game-mfd/utils/hudTones";
import clsx from "clsx";
import styles from "./hud.module.css";
import { TONE_CLASS_NAMES } from "./toneClassNames";

interface Props {
  /** Null: the game does not give the value */
  readonly percent: number | null;
  readonly radius: number;
  readonly strokeWidth: number;
  readonly tone?: HudTone;
}

/** Inside of an `<svg>` with the center 100, 100. It starts at the top. */
export const HudRing = ({
  percent,
  radius,
  strokeWidth,
  tone = HudTone.Accent,
}: Props) => (
  <g
    className={TONE_CLASS_NAMES[tone]}
    fill="none"
    strokeWidth={strokeWidth}
    transform="rotate(-90 100 100)"
  >
    <circle cx="100" cy="100" r={radius} stroke="var(--hud-track)" />
    <circle
      className={clsx(styles.animated)}
      cx="100"
      cy="100"
      r={radius}
      stroke="var(--tone)"
      pathLength="100"
      style={{ strokeDasharray: `${clampPercent(percent)} 100` }}
    />
  </g>
);
