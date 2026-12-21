"use client";

import { Tile } from "@/modules/common/components/Tile";
import { useGameActionRequests } from "@/modules/remote-control-program/hooks/useGameActionRequests";
import {
  ACTION_CATEGORIES,
  INSPECTOR_SECTION_IDS,
} from "../utils/inspectorSections";
import { ActionButton } from "./ActionButton";

interface Props {
  readonly ownerCitizenId: string;
  /**
   * The actions that the viewer can request: all of the own citizen, else
   * the actions of the grants for actions (decision 67). The section hides
   * the other actions.
   */
  readonly actionNames: readonly string[];
}

/**
 * The actions of the Game Telemetry that the viewer can request, in the
 * order of the game. A toast shows the result of each request, and the
 * action log shows it too.
 */
export const ActionsSection = ({ ownerCitizenId, actionNames }: Props) => {
  const { getPendingActionNames, requestAction } = useGameActionRequests({
    hasSuccessToast: true,
  });
  const pendingActionNames = getPendingActionNames(ownerCitizenId);

  const categories = ACTION_CATEGORIES.flatMap(({ category, actions }) => {
    const requestableActions = actions.filter((action) =>
      actionNames.includes(action.name),
    );
    return requestableActions.length > 0
      ? [{ category, actions: requestableActions }]
      : [];
  });

  return (
    <Tile
      id={INSPECTOR_SECTION_IDS.actions}
      heading="Aktionen"
      childrenClassName="flex flex-col gap-4"
    >
      {categories.map(({ category, actions }) => (
        <section key={category} className="flex flex-col gap-2">
          <h3 className="font-mono text-sm font-bold">{category}</h3>

          <ul className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <ActionButton
                key={action.name}
                action={action}
                isPending={pendingActionNames.has(action.name)}
                onRequest={(holdMilliseconds) =>
                  void requestAction({
                    ownerCitizenId,
                    actionName: action.name,
                    holdMilliseconds,
                  })
                }
              />
            ))}
          </ul>
        </section>
      ))}
    </Tile>
  );
};
