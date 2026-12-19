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
  /** Null as the shown value: the game does not give it */
  readonly format?: (shownValue: number | null) => {
    readonly text: string;
    readonly unit: string | null;
  };
  /** A plus before a positive number */
  readonly hasSign?: boolean;
  readonly tone?: HudTone;
  /** A long number gets smaller, so that it fits into the width of the display */
  readonly isFitted?: boolean;
  readonly className?: string;
}

/** The widths of one character, as a part of the size of the number */
const DIGIT_WIDTH = 0.62;
const UNIT_CHARACTER_WIDTH = 0.34;
const UNIT_MARGIN = 0.2;

const getFittedSize = (text: string, unit: string | null) => {
  const unitWidth = unit ? UNIT_MARGIN + unit.length * UNIT_CHARACTER_WIDTH : 0;
  return `calc(100cqw / ${text.length * DIGIT_WIDTH + unitWidth})`;
};

export const HudNumber = ({
  value,
  fractionDigits = 0,
  format,
  hasSign = false,
  tone = HudTone.Accent,
  isFitted = false,
  className,
}: Props) => {
  const shownValue = useAnimatedNumber(value, { fractionDigits });
  const { text, unit } = format?.(shownValue) ?? {
    text: formatHudNumber(shownValue, fractionDigits),
    unit: null,
  };

  const content = (
    <>
      {hasSign && shownValue !== null && shownValue > 0 && "+"}
      {text}
      {unit && (
        <small className="ml-[0.18em] text-[0.5em] font-normal text-(--hud-dim)">
          {unit}
        </small>
      )}
    </>
  );

  return (
    <span
      className={clsx(
        styles.number,
        TONE_CLASS_NAMES[tone],
        "text-(--tone-ink)",
        className,
      )}
    >
      {isFitted ? (
        <span style={{ fontSize: `min(1em, ${getFittedSize(text, unit)})` }}>
          {content}
        </span>
      ) : (
        content
      )}
    </span>
  );
};
