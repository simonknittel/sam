"use client";

import { useHold } from "@/modules/game-mfd/hooks/useHold";
import type { HudIconName } from "@/modules/game-mfd/utils/hudIcons";
import clsx from "clsx";
import styles from "./hud.module.css";
import { HudIcon } from "./HudIcon";
import { HudKeyLabel } from "./HudKey";

/** Long enough that no short touch can trigger it. StarDeck uses the same. */
const HOLD_MILLISECONDS = 1_500;

interface Props {
  readonly label: string;
  /** The real name of the action, for the details of the key */
  readonly actionName: string;
  readonly icon: HudIconName;
  readonly isPending?: boolean;
  readonly isInactive?: boolean;
  /** The label next to the icon, for a key with two or more columns */
  readonly isWide?: boolean;
  readonly onComplete: () => void;
}

/** A key for a destructive action. A short press does nothing. */
export const HudHoldKey = ({
  label,
  actionName,
  icon,
  isPending = false,
  isInactive = false,
  isWide = false,
  onComplete,
}: Props) => {
  const { progress, isHolding, handlers } = useHold({
    durationMilliseconds: HOLD_MILLISECONDS,
    isDisabled: isInactive || isPending,
    onComplete,
  });
  const secondsLeft = ((1 - progress) * HOLD_MILLISECONDS) / 1_000;

  return (
    <button
      type="button"
      className={clsx(styles.key, styles.hold, {
        [styles.unknown]: isInactive,
        [styles.pending]: isPending,
        "gap-2.5": isWide,
        "flex-col gap-1": !isWide,
      })}
      aria-label={`${label}, press and hold`}
      aria-disabled={isInactive || isPending}
      title={`${label} (${actionName}, press and hold)`}
      {...handlers}
    >
      <span
        className={clsx("relative grid shrink-0 place-items-center", {
          "size-14": isWide,
          "size-10": !isWide,
        })}
      >
        <svg
          viewBox="0 0 64 64"
          className="absolute inset-0 size-full -rotate-90"
          fill="none"
          strokeWidth="6"
          aria-hidden
        >
          <circle cx="32" cy="32" r="28" stroke="var(--hud-faint)" />
          <circle
            cx="32"
            cy="32"
            r="28"
            stroke="var(--hud-caution)"
            pathLength="100"
            strokeDasharray={`${progress * 100} 100`}
          />
        </svg>
        <HudIcon
          name={icon}
          className={clsx({ "size-8": isWide, "size-6": !isWide })}
        />
      </span>

      <span
        className={clsx("flex max-w-full min-w-0 flex-col", {
          "items-start": isWide,
        })}
      >
        <HudKeyLabel
          className={clsx({
            "text-base": isWide,
            "text-[length:calc(var(--hud-cell)*0.115)]": !isWide,
          })}
        >
          {label}
        </HudKeyLabel>
        {isWide && (
          <span className="px-1 text-sm font-medium text-(--hud-caution) tabular-nums">
            {isHolding ? `${secondsLeft.toFixed(1)} S` : "HOLD"}
          </span>
        )}
      </span>
    </button>
  );
};
