"use client";

import type { DashboardWidgetType } from "@sam-monorepo/domain";
import { ActionKey } from "../controls/ActionKey";
import type { WidgetOfType } from "./widgetDefinition";

interface Props {
  readonly widget: WidgetOfType<DashboardWidgetType.Action>;
}

export const ActionWidget = ({ widget }: Props) => (
  <ActionKey
    actionName={widget.action_name}
    holdMilliseconds={widget.hold_milliseconds}
    label={widget.label}
  />
);
