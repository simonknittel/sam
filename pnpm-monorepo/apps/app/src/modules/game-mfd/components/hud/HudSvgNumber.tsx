"use client";

import { useAnimatedNumber } from "@/modules/game-mfd/hooks/useAnimatedNumber";
import { formatHudNumber } from "@/modules/game-mfd/utils/formatHudNumber";
import { HudTone } from "@/modules/game-mfd/utils/hudTones";
import clsx from "clsx";
import styles from "./hud.module.css";
import { TONE_CLASS_NAMES } from "./toneClassNames";

interface Props {
  /** Null: the game does not give the value */
  readonly value: number | null;
  readonly fractionDigits?: number;
  readonly tone?: HudTone;
  /** The center of the text */
  readonly x: number;
  /** The base line of the text */
  readonly y: number;
  readonly fontSize: number;
}

/** A number inside of an `<svg>` */
export const HudSvgNumber = ({
  value,
  fractionDigits = 0,
  tone = HudTone.Accent,
  x,
  y,
  fontSize,
}: Props) => {
  const shownValue = useAnimatedNumber(value, { fractionDigits });

  return (
    <text
      className={clsx(
        styles.number,
        TONE_CLASS_NAMES[tone],
        "text-(--tone-ink)",
      )}
      x={x}
      y={y}
      fontSize={fontSize}
      textAnchor="middle"
    >
      {formatHudNumber(shownValue, fractionDigits)}
    </text>
  );
};
