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
import { usePendingPress } from "../../controls/usePendingPress";
import {
  useDashboardGroups,
  type DashboardGroupEntry,
} from "../../runtime/DashboardGroupsContext";
import { GAME_ACTION_PRESENTATIONS } from "../../utils/gameActionPresentations";

interface Props {
  readonly actionName: GameActionName;
  readonly holdMilliseconds: number | null;
  /** The listed citizens, also without access */
  readonly entries: readonly DashboardGroupEntry[];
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
  entries,
}: Props) => {
  const { isPressBlocked } = useDashboardGroups();
  const [isRequesting, setIsRequesting] = useState(false);

  const plan = planAllKeyPress(
    actionName,
    holdMilliseconds,
    entries.flatMap(({ runtime }) =>
      runtime
        ? [
            {
              runtime,
              status: runtime.status,
              canRequestAction: runtime.canRequestAction,
              playerStatus: runtime.getState(CapabilityId.PlayerStatus).state,
            },
          ]
        : [],
    ),
  );
  const { isChangePending, press } = usePendingPress(plan.isOn);

  const presentation = GAME_ACTION_PRESENTATIONS[actionName];
  const countText = `${plan.targets.length}/${entries.length}`;
  const title = `${presentation.label} for ${plan.targets.length} of ${entries.length} (${actionName})`;
  const isPending = isRequesting || isChangePending;
  const isInactive = plan.targets.length <= 0;

  /** True when at least one citizen applied the action */
  const requestAll = async () => {
    setIsRequesting(true);
    const results = await Promise.all(
      plan.requests.map(({ citizen, actionName: requestedActionName }) =>
        citizen.runtime.requestAction(requestedActionName, holdMilliseconds, {
          hasToast: false,
        }),
      ),
    );
    setIsRequesting(false);

    const failedCount = results.filter((isApplied) => !isApplied).length;
    if (failedCount > 0)
      toast.error(
        `${presentation.label} für alle: Bei ${failedCount} von ${results.length} Citizens wurde die Aktion nicht ausgeführt.`,
      );
    return failedCount < results.length;
  };
  const pressAll = () => {
    if (isPressBlocked() || plan.requests.length <= 0) return;

    void press(requestAll, true);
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
        onComplete={pressAll}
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
      onPress={pressAll}
    >
      <span className="text-xs leading-none font-semibold">{countText}</span>
    </HudKey>
  );
};
