import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./hud.module.css";

export enum HudLampLevel {
  Off = "off",
  On = "on",
  Caution = "caution",
  Warning = "warning",
}

const LEVEL_CLASS_NAMES: Readonly<Record<HudLampLevel, string | null>> = {
  [HudLampLevel.Off]: null,
  [HudLampLevel.On]: styles.lampOn,
  [HudLampLevel.Caution]: styles.lampCaution,
  [HudLampLevel.Warning]: styles.lampWarning,
};

const LEVEL_TEXTS: Readonly<Record<HudLampLevel, string>> = {
  [HudLampLevel.Off]: "off",
  [HudLampLevel.On]: "on",
  [HudLampLevel.Caution]: "caution",
  [HudLampLevel.Warning]: "warning",
};

interface Props {
  /** Null: the game does not give the state */
  readonly level: HudLampLevel | null;
  readonly isFlashing?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

export const HudLamp = ({
  level,
  isFlashing = false,
  className,
  children,
}: Props) => (
  <div
    className={clsx(
      styles.lamp,
      level !== null && LEVEL_CLASS_NAMES[level],
      { [styles.flashing]: isFlashing, "opacity-50": level === null },
      className,
    )}
  >
    <span>
      {children}
      <span className="sr-only">
        {`: ${level === null ? "unknown" : LEVEL_TEXTS[level]}`}
      </span>
    </span>
  </div>
);
