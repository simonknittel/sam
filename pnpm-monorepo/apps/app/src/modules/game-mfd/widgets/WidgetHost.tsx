"use client";

import {
  parseDashboardWidget,
  type DashboardWidget,
  type DashboardWidgetType,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import { catchError } from "next/error";
import { HudDisplay } from "../components/hud/HudDisplay";
import { HudScale } from "../components/hud/HudScale";
import { HudTile } from "../components/hud/HudTile";
import type { WidgetDefinition } from "./widgetDefinition";
import { WIDGETS } from "./widgets";

interface Props {
  readonly widget: StoredDashboardWidget;
}

/** One widget of the document on its place in the grid */
export const WidgetHost = ({ widget }: Props) => (
  <HudTile {...widget} accentColor={parseDashboardWidget(widget)?.accent_color}>
    <WidgetBody widget={widget} />
  </HudTile>
);

/**
 * The widget without its place. An unknown widget or an error in one widget
 * does not stop the other widgets.
 */
export const WidgetBody = ({ widget }: Props) => {
  const parsedWidget = parseDashboardWidget(widget);

  return (
    <WidgetErrorBoundary>
      {parsedWidget ? (
        <WidgetContent widget={parsedWidget} />
      ) : (
        <HudDisplay emptyText="NOT SUPPORTED" />
      )}
    </WidgetErrorBoundary>
  );
};

interface WidgetContentProps {
  readonly widget: DashboardWidget;
}

const WidgetContent = ({ widget }: WidgetContentProps) => {
  // TypeScript cannot see that the definition and the widget have the same type
  const { Component, getDesignSize } = WIDGETS[
    widget.type
  ] as WidgetDefinition<DashboardWidgetType>;

  return (
    <HudScale size={widget} designSize={getDesignSize(widget)}>
      <Component widget={widget} />
    </HudScale>
  );
};

const WidgetErrorBoundary = catchError(() => <HudDisplay emptyText="ERROR" />);
