import {
  CapabilityId,
  type DashboardWidgetTypeWithCapability,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import type { ComponentType } from "react";
import { defineStateWidget, type StateWidgetProps } from "./widgetDefinition";

/** For a widget of the ship. On foot, it shows "NO VEHICLE". */
export const defineVehicleWidget = <
  Type extends DashboardWidgetTypeWithCapability<CapabilityId.PlayerStatus>,
>(
  Component: ComponentType<StateWidgetProps<Type, VehicleStatus>>,
  { hasTitle }: { readonly hasTitle?: boolean } = {},
) =>
  defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    hasTitle,
    select: ({ value }) => value.vehicle,
    emptyText: "NO VEHICLE",
    Component,
  });
