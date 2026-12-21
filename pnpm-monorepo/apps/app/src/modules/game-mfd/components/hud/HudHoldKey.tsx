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
  /**
   * For a small place: a smaller ring next to the label, or above it when
   * the label does not fit, and no HOLD text. The label stays, because it is
   * the real name of the action.
   */
  readonly isCompact?: boolean;
  readonly onComplete: () => void;
}

/** A key for a destructive action. A short press does nothing. */
export const HudHoldKey = ({
  label,
  actionName,
  icon,
  isPending = false,
  isInactive = false,
  isCompact = false,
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
        "flex-col gap-0.5": !isCompact,
        "flex-row flex-wrap content-center gap-1": isCompact,
        [styles.unknown]: isInactive,
        [styles.pending]: isPending,
      })}
      aria-label={`${label}, press and hold`}
      aria-disabled={isInactive || isPending}
      title={`${label} (${actionName}, press and hold)`}
      {...handlers}
    >
      <span
        className={clsx("relative grid shrink-0 place-items-center", {
          "size-10": !isCompact,
          "size-6": isCompact,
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
          className={clsx({ "size-6": !isCompact, "size-3.5": isCompact })}
        />
      </span>

      <HudKeyLabel className="text-[length:calc(var(--hud-cell)*0.12)]">
        {label}
      </HudKeyLabel>
      {!isCompact && (
        <span className="text-[length:calc(var(--hud-cell)*0.11)] font-medium text-(--hud-caution) tabular-nums">
          {isHolding ? `${secondsLeft.toFixed(1)} S` : "HOLD"}
        </span>
      )}
    </button>
  );
};
