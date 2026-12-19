"use client";

import { getDestructiveActionText } from "@/modules/remote-control-program/utils/destructiveActions";
import {
  GAME_ACTIONS,
  type DashboardWidgetType,
  type GameActionCategory,
} from "@sam-monorepo/domain";
import { HudHoldKey } from "../components/hud/HudHoldKey";
import { HudKey } from "../components/hud/HudKey";
import { isActionInEffect } from "../controls/gameControls";
import { usePlayerStatus } from "../controls/useGameControl";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { GAME_ACTION_PRESENTATIONS } from "../utils/gameActionPresentations";
import type { WidgetOfType } from "./widgetDefinition";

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

const MINIMUM_WIDTH_OF_WIDE_KEY = 2;

interface Props {
  readonly widget: WidgetOfType<DashboardWidgetType.Action>;
}

/**
 * A key for one action. The key of a destructive action always needs a long
 * press and always shows its real name, thus a shared dashboard cannot
 * deceive its viewers.
 */
export const ActionWidget = ({ widget }: Props) => {
  const { action_name: actionName, hold_milliseconds: holdMilliseconds } =
    widget;
  const { pendingActionNames, requestAction } = useDashboardRuntime();
  const status = usePlayerStatus();

  const { label, icon } = GAME_ACTION_PRESENTATIONS[actionName];
  const isPending = pendingActionNames.has(actionName);
  // Without a status, the game decides
  const isInactive =
    status !== null &&
    status.vehicle === null &&
    VEHICLE_ACTION_NAMES.has(actionName);
  const isWide =
    widget.width >= MINIMUM_WIDTH_OF_WIDE_KEY && widget.width > widget.height;
  const request = () => void requestAction(actionName, holdMilliseconds);

  if (getDestructiveActionText(actionName) !== undefined)
    return (
      <HudHoldKey
        label={label}
        icon={icon}
        isPending={isPending}
        isInactive={isInactive}
        isWide={isWide}
        onComplete={request}
      />
    );

  return (
    <HudKey
      label={widget.label ?? label}
      // The label of the owner can tell anything, thus this shows the action
      title={`${widget.label ?? label} (${actionName})`}
      icon={icon}
      isOn={isActionInEffect(actionName, status)}
      isPending={isPending}
      isInactive={isInactive}
      className={isWide ? "gap-3" : undefined}
      onPress={request}
    />
  );
};
