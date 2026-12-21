import {
  DashboardGroupCellKind,
  DashboardGroupLayout,
  DashboardGroupSource,
  dashboardWidgetSchema,
  type DashboardGroupCell,
  type DashboardWidget,
} from "./dashboardDocument.js";
import { GaugeDisplay, GaugeFieldId } from "./gaugeFields.js";
import {
  DASHBOARD_WIDGETS,
  DashboardWidgetSettings,
  type DashboardWidgetType,
} from "./widgetCatalog.js";

/** The first cell of a new group widget, and the new value of the editor */
export const DEFAULT_GROUP_GAUGE_CELL: DashboardGroupCell = {
  kind: DashboardGroupCellKind.Gauge,
  field_id: GaugeFieldId.Health,
  display: GaugeDisplay.Bar,
};

/** The second cell of a new group widget, and the new action of the editor */
export const DEFAULT_GROUP_ACTION_CELL: DashboardGroupCell = {
  kind: DashboardGroupCellKind.Action,
  action_name: "v_lights",
  hold_milliseconds: null,
};

const createDefaultSettings = (
  settings: DashboardWidgetSettings,
  pageIds: readonly string[],
) => {
  switch (settings) {
    case DashboardWidgetSettings.None:
      return {};
    case DashboardWidgetSettings.Control:
      return { is_display_only: false };
    case DashboardWidgetSettings.Gauge:
      return { field_id: GaugeFieldId.Speed, display: GaugeDisplay.Number };
    case DashboardWidgetSettings.Action:
      return { action_name: "v_lights", hold_milliseconds: null };
    case DashboardWidgetSettings.PageSwitcher:
      return { page_ids: [...pageIds] };
    case DashboardWidgetSettings.Group:
      return {
        source: DashboardGroupSource.Everyone,
        citizen_ids: [],
        includes_viewer: false,
        layout: DashboardGroupLayout.Rows,
        cells: [DEFAULT_GROUP_GAUGE_CELL, DEFAULT_GROUP_ACTION_CELL],
        has_all_keys: false,
      };
    default:
      throw new Error(`Unknown widget settings: ${settings satisfies never}`);
  }
};

/**
 * A new widget with the settings that the user can change afterwards.
 * `pageIds`: the pages of the dashboard, for the tabs of a page switcher.
 */
export const createDefaultWidget = (
  type: DashboardWidgetType,
  position: Pick<DashboardWidget, "id" | "x" | "y" | "width" | "height">,
  pageIds: readonly string[],
): DashboardWidget =>
  dashboardWidgetSchema.parse({
    ...position,
    type,
    label: null,
    ...createDefaultSettings(DASHBOARD_WIDGETS[type].settings, pageIds),
  });
