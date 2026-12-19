import { clampPercent } from "@/modules/game-mfd/utils/hudGeometry";
import { HudTone } from "@/modules/game-mfd/utils/hudTones";
import clsx from "clsx";
import styles from "./hud.module.css";
import { TONE_CLASS_NAMES } from "./toneClassNames";

interface Props {
  /** Null: the game does not give the value */
  readonly percent: number | null;
  readonly tone?: HudTone;
  /** Without it, as many as the width allows */
  readonly segments?: number;
  readonly isSlanted?: boolean;
  /** Needs a height */
  readonly className?: string;
}

/** A bar of segments. A number next to it gives the value to screen readers. */
export const HudBar = ({
  percent,
  tone = HudTone.Accent,
  segments,
  isSlanted = false,
  className,
}: Props) => (
  <div
    className={clsx(
      styles.bar,
      TONE_CLASS_NAMES[tone],
      { [styles.slanted]: isSlanted },
      className,
    )}
    style={segments ? { "--segment": `${100 / segments}%` } : undefined}
    aria-hidden
  >
    <div
      className={clsx(styles.barFill, styles.animated)}
      style={{ width: `${clampPercent(percent)}%` }}
    />
  </div>
);
