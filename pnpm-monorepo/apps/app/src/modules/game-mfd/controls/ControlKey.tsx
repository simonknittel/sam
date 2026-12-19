"use client";

import type { ReactNode } from "react";
import { HudKey } from "../components/hud/HudKey";
import { HudReadout } from "../components/hud/HudReadout";
import { NO_VALUE_TEXT } from "../utils/formatHudNumber";
import { ControlPosition, type GameControlId } from "./gameControls";
import { useGameControl } from "./useGameControl";

interface Props {
  readonly controlId: GameControlId;
  /** Shows the state, but has no press */
  readonly isDisplayOnly: boolean;
  /** Replaces the label of the control */
  readonly label?: string | null;
  readonly iconClassName?: string;
  readonly hasPositionText?: boolean;
  /** False for a low key with "display only": the texts need the space */
  readonly hasReadoutIcon?: boolean;
  readonly hasIconBeside?: boolean;
  /** Replaces the icon and the label, for example with a drawing */
  readonly children?: ReactNode;
}

/** A key of one control, or its state as a text when it is display only */
export const ControlKey = ({
  controlId,
  isDisplayOnly,
  label,
  iconClassName,
  hasPositionText = false,
  hasReadoutIcon = true,
  hasIconBeside = false,
  children,
}: Props) => {
  const { control, reading, positionText, isPending, actionName, press } =
    useGameControl(controlId);
  const shownLabel = label ?? control.label;

  if (isDisplayOnly)
    return (
      <HudReadout
        label={shownLabel}
        icon={hasReadoutIcon ? control.icon : undefined}
        stateText={positionText ?? NO_VALUE_TEXT}
      />
    );

  return (
    <HudKey
      label={shownLabel}
      // The label of the owner can tell anything, thus this shows the action
      title={actionName === null ? undefined : `${shownLabel} (${actionName})`}
      icon={children === undefined ? control.icon : undefined}
      iconClassName={iconClassName}
      isOn={getLight(reading?.position ?? null)}
      isInEffect={reading?.isInEffect ?? null}
      isPending={isPending}
      isInactive={(reading?.position ?? null) === null}
      isMomentarilyFixed={actionName === null}
      className={hasIconBeside ? "gap-3" : undefined}
      secondLabel={
        hasPositionText ? (positionText ?? NO_VALUE_TEXT) : undefined
      }
      onPress={() => void press()}
    >
      {children}
    </HudKey>
  );
};

const getLight = (position: ControlPosition | null) => {
  if (position === null || position === ControlPosition.Moving) return null;
  return position === ControlPosition.On;
};
