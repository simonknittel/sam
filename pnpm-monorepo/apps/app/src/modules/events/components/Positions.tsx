"use client";

import type { ComponentProps } from "react";
import { LineupClipboardProvider } from "./LineupClipboardContext";
import { LineupOrderProvider } from "./LineupOrderContext/Context";
import { LineupVisibilityProvider, ToggleAll } from "./LineupVisibilityContext";

interface Props extends ComponentProps<typeof LineupOrderProvider> {
  readonly className?: string;
  readonly canManagePositions?: boolean;
  /**
   * A viewer who cannot manage this lineup copies a position into a lineup
   * that they manage
   */
  readonly canCopyPositions?: boolean;
}

export const Positions = ({
  container,
  positions,
  canManagePositions,
  canCopyPositions,
  variantCatalog,
  myShips,
  myRoleIds,
  allEventCitizens,
  showActions,
}: Props) => {
  return (
    <LineupVisibilityProvider items={positions}>
      <ToggleAll className="ml-auto" />

      <LineupClipboardProvider>
        <LineupOrderProvider
          container={container}
          positions={positions}
          showManage={canManagePositions}
          showCopy={canCopyPositions}
          variantCatalog={variantCatalog}
          myShips={myShips}
          myRoleIds={myRoleIds}
          allEventCitizens={allEventCitizens}
          showActions={showActions}
          className="flex flex-col gap-px"
        />
      </LineupClipboardProvider>
    </LineupVisibilityProvider>
  );
};
