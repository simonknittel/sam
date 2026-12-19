import {
  CapabilityId,
  type DashboardWidgetType,
  type PlayerStatusValue,
  type PlayerVitals,
} from "@sam-monorepo/domain";
import type { ComponentType } from "react";
import { defineStateWidget, type StateWidgetProps } from "./widgetDefinition";

export interface VitalsData {
  readonly vitals: PlayerVitals;
  readonly status: PlayerStatusValue;
}

/** For a widget of the player. In the main menu, it shows "NO PLAYER". */
export const defineVitalsWidget = <Type extends DashboardWidgetType>(
  title: string | null,
  Component: ComponentType<StateWidgetProps<Type, VitalsData>>,
) =>
  defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    title,
    select: ({ value: status }): VitalsData | null =>
      status.vitals ? { vitals: status.vitals, status } : null,
    emptyText: "NO PLAYER",
    Component,
  });
