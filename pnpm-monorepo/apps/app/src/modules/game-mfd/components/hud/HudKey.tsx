"use client";

import type { HudIconName } from "@/modules/game-mfd/utils/hudIcons";
import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./hud.module.css";
import { HudIcon } from "./HudIcon";

interface Props {
  readonly label: string;
  /** A second line below the label, for example "ON" */
  readonly secondLabel?: string;
  /** Replaces the label on the key. The label stays the accessible name. */
  readonly children?: ReactNode;
  /** Without it, the label */
  readonly title?: string;
  readonly icon?: HudIconName;
  /** For example a smaller icon */
  readonly iconClassName?: string;
  /**
   * The state of the game that the key changes. Null: unknown. Undefined: the
   * key has no state, and no light.
   */
  readonly isOn?: boolean | null;
  /**
   * A small lamp next to the light: the setting has an effect now. Null: the
   * game does not tell.
   */
  readonly isInEffect?: boolean | null;
  /** The request runs, or the new state did not arrive yet */
  readonly isPending?: boolean;
  /** The game cannot do it now, for example without a vehicle */
  readonly isInactive?: boolean;
  /** The key stays bright, but a press does nothing: the landing gear moves */
  readonly isMomentarilyFixed?: boolean;
  /** The icon next to the label, for a key that is wider than high */
  readonly hasIconBeside?: boolean;
  readonly onPress: () => void;
}

export const HudKey = ({
  label,
  secondLabel,
  children,
  title = label,
  icon,
  iconClassName = "size-9",
  isOn,
  isInEffect = null,
  isPending = false,
  isInactive = false,
  isMomentarilyFixed = false,
  hasIconBeside = false,
  onPress,
}: Props) => {
  const isDisabled = isInactive || isPending || isMomentarilyFixed;

  return (
    <button
      type="button"
      className={clsx(styles.key, {
        [styles.stateful]: isOn !== undefined,
        [styles.on]: isOn === true && !isInactive,
        [styles.unknown]: isInactive,
        [styles.pending]: isPending,
        "gap-3": hasIconBeside,
        "flex-col gap-1.5": !hasIconBeside,
      })}
      aria-label={children === undefined ? undefined : label}
      aria-pressed={isOn ?? undefined}
      aria-disabled={isDisabled}
      title={title}
      onClick={() => {
        if (!isDisabled) onPress();
      }}
    >
      {icon && (
        <HudIcon
          name={icon}
          className={clsx("max-h-[44cqh] shrink-0", iconClassName)}
        />
      )}
      {children === undefined ? <HudKeyLabel>{label}</HudKeyLabel> : children}
      {secondLabel !== undefined && (
        <span className="text-xl leading-none font-semibold">
          {secondLabel}
        </span>
      )}
      {isInEffect !== null && !isInactive && (
        <span
          className={clsx(styles.effectLamp, {
            [styles.effectLampOn]: isInEffect,
          })}
          aria-hidden
        />
      )}
    </button>
  );
};

interface HudKeyLabelProps {
  readonly className?: string;
  readonly children: ReactNode;
}

export const HudKeyLabel = ({
  className = "text-sm",
  children,
}: HudKeyLabelProps) => (
  <span
    className={clsx(
      "max-w-full truncate px-1 font-medium tracking-wide [font-stretch:88%]",
      className,
    )}
  >
    {children}
  </span>
);
