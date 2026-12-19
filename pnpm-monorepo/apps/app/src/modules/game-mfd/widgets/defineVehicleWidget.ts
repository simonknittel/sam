import {
  CapabilityId,
  type DashboardWidgetType,
  type PlayerStatusValue,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import type { ComponentType } from "react";
import { defineStateWidget, type StateWidgetProps } from "./widgetDefinition";

export interface VehicleData {
  readonly vehicle: VehicleStatus;
  readonly status: PlayerStatusValue;
}

/** For a widget of the ship. On foot, it shows "NO VEHICLE". */
export const defineVehicleWidget = <Type extends DashboardWidgetType>(
  title: string | null,
  Component: ComponentType<StateWidgetProps<Type, VehicleData>>,
) =>
  defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    title,
    select: ({ value: status }): VehicleData | null =>
      status.vehicle ? { vehicle: status.vehicle, status } : null,
    emptyText: "NO VEHICLE",
    Component,
  });
