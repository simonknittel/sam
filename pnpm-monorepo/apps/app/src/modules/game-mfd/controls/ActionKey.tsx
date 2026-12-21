"use client";

import {
  isDestructiveGameAction,
  type GameActionName,
} from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { FaLock } from "react-icons/fa6";
import { HudHoldKey } from "../components/hud/HudHoldKey";
import { HudKey } from "../components/hud/HudKey";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { usePlayerStatusState } from "../runtime/usePlayerStatusState";
import { GAME_ACTION_PRESENTATIONS } from "../utils/gameActionPresentations";
import { readAction } from "./gameControls";
import { getRequestedActionName } from "./keyAction";
import { usePendingPress } from "./usePendingPress";
import { isActionInactive } from "./vehicleActions";

const ignore = () => undefined;

interface Props {
  readonly actionName: GameActionName;
  /** How long the game holds the key of the action. Null: a short press. */
  readonly holdMilliseconds?: number | null;
  /** Replaces the label of the action, but not of a destructive one */
  readonly label?: string | null;
  readonly iconClassName?: string;
  /**
   * Replaces the shown label. Null: only the icon, and a compact key for a
   * destructive action.
   */
  readonly children?: ReactNode;
}

/**
 * A key for one action. The key of a destructive action always needs a long
 * press and always shows its real name, thus a shared dashboard cannot
 * deceive its viewers. Without a grant for the action, the key of another
 * citizen shows a lock.
 */
export const ActionKey = ({
  actionName,
  holdMilliseconds = null,
  label,
  iconClassName,
  children,
}: Props) => {
  const { pendingActionNames, canRequestAction } = useDashboardRuntime();
  const state = usePlayerStatusState();
  const reading = readAction(actionName, state);
  const { isChangePending, press } = usePendingPress(reading?.position ?? null);

  const presentation = GAME_ACTION_PRESENTATIONS[actionName];
  const requestedActionName = getRequestedActionName({
    actionName,
    holdMilliseconds,
    reading,
    canRequestAction,
  });
  if (requestedActionName === null)
    return (
      <HudKey
        label={presentation.label}
        title={`${presentation.label} (${actionName}, no grant)`}
        isInactive
        onPress={ignore}
      >
        <FaLock className="size-7 max-h-[44cqh]" aria-hidden />
      </HudKey>
    );

  const isPending =
    pendingActionNames.has(requestedActionName) || isChangePending;
  const isInactive = isActionInactive(actionName, state);
  const request = () =>
    void press({
      actionName: requestedActionName,
      holdMilliseconds,
      isChangeExpected:
        reading !== null && (reading.isToggle || reading.isInEffect === false),
    });

  if (isDestructiveGameAction(actionName))
    return (
      <HudHoldKey
        label={presentation.label}
        actionName={actionName}
        icon={presentation.icon}
        isPending={isPending}
        isInactive={isInactive}
        isCompact={children === null}
        onComplete={request}
      />
    );

  const shownLabel = label ?? presentation.label;

  return (
    <HudKey
      label={shownLabel}
      // The label of the owner can tell anything, thus this shows the action
      title={`${shownLabel} (${requestedActionName})`}
      icon={presentation.icon}
      iconClassName={iconClassName}
      isOn={reading?.isInEffect}
      isPending={isPending}
      isInactive={isInactive}
      onPress={request}
    >
      {children}
    </HudKey>
  );
};
