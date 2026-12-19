import {
  DASHBOARD_WIDGETS,
  DashboardWidgetType,
  GAUGE_FIELDS,
  parseDashboardWidget,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import { GAME_ACTION_PRESENTATIONS } from "../../utils/gameActionPresentations";

/** What the user calls the widget: its own label, its value or its type */
export const getWidgetName = (storedWidget: StoredDashboardWidget): string => {
  const widget = parseDashboardWidget(storedWidget);
  if (!widget) return "Unbekanntes Widget";
  if (widget.label) return widget.label;

  switch (widget.type) {
    case DashboardWidgetType.Gauge:
      return GAUGE_FIELDS[widget.field_id].name;
    case DashboardWidgetType.Action:
      return GAME_ACTION_PRESENTATIONS[widget.action_name].label;
    default:
      return DASHBOARD_WIDGETS[widget.type].name;
  }
};
