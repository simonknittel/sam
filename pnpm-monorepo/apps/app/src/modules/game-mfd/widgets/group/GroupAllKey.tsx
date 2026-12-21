"use client";

import {
  CapabilityId,
  isDestructiveGameAction,
  type GameActionName,
} from "@sam-monorepo/domain";
import { useState } from "react";
import toast from "react-hot-toast";
import { HudHoldKey } from "../../components/hud/HudHoldKey";
import { HudKey } from "../../components/hud/HudKey";
import { planAllKeyPress } from "../../controls/allKey";
import { STATE_CHANGE_TIMEOUT_MILLISECONDS } from "../../controls/usePendingPress";
import { useDashboardGroups } from "../../runtime/DashboardGroupsContext";
import type { DashboardRuntime } from "../../runtime/DashboardRuntimeContext";
import { useDashboardRuntime } from "../../runtime/DashboardRuntimeContext";
import { GAME_ACTION_PRESENTATIONS } from "../../utils/gameActionPresentations";

/** A listed citizen with access */
export interface GroupAllKeyCitizen {
  readonly citizenId: string;
  readonly runtime: DashboardRuntime;
}

interface Props {
  readonly actionName: GameActionName;
  readonly holdMilliseconds: number | null;
  readonly citizens: readonly GroupAllKeyCitizen[];
  /** The listed citizens, also without access */
  readonly citizenCount: number;
}

interface AppliedPress {
  readonly previousIsOn: boolean | null;
  /** On the time of SAM */
  readonly endsAt: number;
}

/**
 * The key that sends the action of a cell to each listed citizen for whom the
 * single key works (`planAllKeyPress()`). It is lit when all of them with a
 * known position have the position of the action. One message tells how many
 * did not apply it.
 */
export const GroupAllKey = ({
  actionName,
  holdMilliseconds,
  citizens,
  citizenCount,
}: Props) => {
  const { now } = useDashboardRuntime();
  const { isPressBlocked } = useDashboardGroups();
  const [isRequesting, setIsRequesting] = useState(false);
  const [appliedPress, setAppliedPress] = useState<AppliedPress | null>(null);

  const runtimesByCitizenId = new Map(
    citizens.map(({ citizenId, runtime }) => [citizenId, runtime]),
  );
  const plan = planAllKeyPress(
    actionName,
    holdMilliseconds,
    citizens.map(({ citizenId, runtime }) => ({
      citizenId,
      status: runtime.status,
      canRequestAction: runtime.canRequestAction,
      playerStatus: runtime.getState(CapabilityId.PlayerStatus).state,
    })),
  );
  const isChangePending =
    appliedPress !== null &&
    appliedPress.previousIsOn === plan.isOn &&
    now.getTime() < appliedPress.endsAt;

  const presentation = GAME_ACTION_PRESENTATIONS[actionName];
  const countText = `${plan.targetIds.length}/${citizenCount}`;
  const title = `${presentation.label} for ${plan.targetIds.length} of ${citizenCount} (${actionName})`;
  const isPending = isRequesting || isChangePending;
  const isInactive = plan.targetIds.length <= 0;

  const press = async () => {
    if (isPressBlocked() || plan.requests.length <= 0) return;

    setAppliedPress(null);
    setIsRequesting(true);
    const pressedAt = performance.now();
    const results = await Promise.all(
      plan.requests.map(
        ({ citizenId, actionName: requestedActionName }) =>
          runtimesByCitizenId
            .get(citizenId)
            ?.requestAction(requestedActionName, holdMilliseconds, {
              hasToast: false,
            }) ?? Promise.resolve(false),
      ),
    );
    setIsRequesting(false);

    const failedCount = results.filter((isApplied) => !isApplied).length;
    if (failedCount > 0)
      toast.error(
        `${presentation.label} für alle: Bei ${failedCount} von ${results.length} Citizens wurde die Aktion nicht ausgeführt.`,
      );
    if (plan.isOn !== null && failedCount < results.length)
      setAppliedPress({
        previousIsOn: plan.isOn,
        // `now` is the time of the press, and the answers can take seconds
        endsAt:
          now.getTime() +
          (performance.now() - pressedAt) +
          STATE_CHANGE_TIMEOUT_MILLISECONDS,
      });
  };

  if (isDestructiveGameAction(actionName))
    return (
      <HudHoldKey
        label={`${presentation.label} ${countText}`}
        actionName={actionName}
        icon={presentation.icon}
        isPending={isPending}
        isInactive={isInactive}
        isCompact
        onComplete={() => void press()}
      />
    );

  return (
    <HudKey
      label={`${presentation.label} for all`}
      title={title}
      icon={presentation.icon}
      iconClassName="size-5"
      isOn={plan.isOn ?? undefined}
      isPending={isPending}
      isInactive={isInactive}
      onPress={() => void press()}
    >
      <span className="text-xs leading-none font-semibold">{countText}</span>
    </HudKey>
  );
};
