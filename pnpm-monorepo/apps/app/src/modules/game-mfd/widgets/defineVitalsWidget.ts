import {
  CapabilityId,
  type DashboardWidgetTypeWithCapability,
  type LifeEvent,
  type PlayerVitals,
} from "@sam-monorepo/domain";
import type { ComponentType } from "react";
import { defineStateWidget, type StateWidgetProps } from "./widgetDefinition";

export interface VitalsData {
  readonly vitals: PlayerVitals;
  readonly lastLifeEvent: LifeEvent | null;
}

/** For a widget of the player. In the main menu, it shows "NO PLAYER". */
export const defineVitalsWidget = <
  Type extends DashboardWidgetTypeWithCapability<CapabilityId.PlayerStatus>,
>(
  Component: ComponentType<StateWidgetProps<Type, VitalsData>>,
  { hasTitle }: { readonly hasTitle?: boolean } = {},
) =>
  defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    hasTitle,
    select: ({ value: { vitals, last_life_event } }): VitalsData | null =>
      vitals ? { vitals, lastLifeEvent: last_life_event } : null,
    emptyText: "NO PLAYER",
    Component,
  });
