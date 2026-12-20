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
  readonly onComplete: () => void;
}

/** A key for a destructive action. A short press does nothing. */
export const HudHoldKey = ({
  label,
  actionName,
  icon,
  isPending = false,
  isInactive = false,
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
      className={clsx(styles.key, styles.hold, "flex-col gap-0.5", {
        [styles.unknown]: isInactive,
        [styles.pending]: isPending,
      })}
      aria-label={`${label}, press and hold`}
      aria-disabled={isInactive || isPending}
      title={`${label} (${actionName}, press and hold)`}
      {...handlers}
    >
      <span className="relative grid size-10 shrink-0 place-items-center">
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
        <HudIcon name={icon} className="size-6" />
      </span>

      <HudKeyLabel className="text-[length:calc(var(--hud-cell)*0.12)]">
        {label}
      </HudKeyLabel>
      <span className="text-[length:calc(var(--hud-cell)*0.11)] font-medium text-(--hud-caution) tabular-nums">
        {isHolding ? `${secondsLeft.toFixed(1)} S` : "HOLD"}
      </span>
    </button>
  );
};
