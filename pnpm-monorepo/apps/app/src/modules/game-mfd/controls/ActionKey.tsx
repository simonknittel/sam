"use client";

import {
  GAME_ACTIONS,
  isDestructiveGameAction,
  type GameActionCategory,
  type GameActionName,
} from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { HudHoldKey } from "../components/hud/HudHoldKey";
import { HudKey } from "../components/hud/HudKey";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { usePlayerStatusState } from "../runtime/usePlayerStatusState";
import { GAME_ACTION_PRESENTATIONS } from "../utils/gameActionPresentations";
import { readAction } from "./gameControls";
import { usePendingPress } from "./usePendingPress";

/** These actions also work on foot */
const PLAYER_ACTION_CATEGORIES: ReadonlySet<GameActionCategory> = new Set([
  "player",
  "player_choice",
  "player_emotes",
  "player_input_optical_tracking",
]);

const VEHICLE_ACTION_NAMES: ReadonlySet<string> = new Set(
  GAME_ACTIONS.filter(
    ({ category }) => !PLAYER_ACTION_CATEGORIES.has(category),
  ).map(({ name }) => name),
);

interface Props {
  readonly actionName: GameActionName;
  /** How long the game holds the key of the action. Null: a short press. */
  readonly holdMilliseconds?: number | null;
  /** Replaces the label of the action, but not of a destructive one */
  readonly label?: string | null;
  readonly iconClassName?: string;
  /** The label next to the icon, for a key with two or more columns */
  readonly isWide?: boolean;
  /** Replaces the shown label. Null: only the icon. */
  readonly children?: ReactNode;
}

/**
 * A key for one action. The key of a destructive action always needs a long
 * press and always shows its real name, thus a shared dashboard cannot
 * deceive its viewers.
 */
export const ActionKey = ({
  actionName,
  holdMilliseconds = null,
  label,
  iconClassName,
  isWide = false,
  children,
}: Props) => {
  const { pendingActionNames } = useDashboardRuntime();
  const state = usePlayerStatusState();
  const reading = readAction(actionName, state);
  const { isChangePending, press } = usePendingPress(reading?.position ?? null);

  const presentation = GAME_ACTION_PRESENTATIONS[actionName];
  // The hold time belongs to the action that the user selected
  const requestedActionName =
    holdMilliseconds === null && reading
      ? reading.requestedActionName
      : actionName;
  const isPending =
    pendingActionNames.has(requestedActionName) || isChangePending;
  // Without a state, the game decides
  const isInactive =
    state !== null &&
    state.value.vehicle === null &&
    VEHICLE_ACTION_NAMES.has(actionName);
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
        isWide={isWide}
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
      hasIconBeside={isWide}
      onPress={request}
    >
      {children}
    </HudKey>
  );
};
