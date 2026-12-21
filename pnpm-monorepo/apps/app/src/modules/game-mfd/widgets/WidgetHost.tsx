"use client";

import {
  DashboardWidgetType,
  parseDashboardWidget,
  type DashboardWidget,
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

interface WidgetHostProps extends Props {
  /** The own values are old */
  readonly isStale?: boolean;
}

/**
 * One widget of the document on its place in the grid. A group widget shows
 * the age of the values for each citizen, thus the own old values do not
 * change its look.
 */
export const WidgetHost = ({ widget, isStale = false }: WidgetHostProps) => {
  const parsedWidget = parseDashboardWidget(widget);

  return (
    <HudTile
      {...widget}
      accentColor={parsedWidget?.accent_color}
      isStale={isStale && parsedWidget?.type !== DashboardWidgetType.Group}
    >
      <WidgetBody widget={widget} />
    </HudTile>
  );
};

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
