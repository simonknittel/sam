import {
  dashboardAccentColorSchema,
  dashboardDocumentInputSchema,
  dashboardDocumentSchema,
  dashboardNameSchema,
  dashboardSpacingSchema,
  DEFAULT_DASHBOARD_ACCENT_COLOR,
  DEFAULT_DASHBOARD_SPACING,
  isDashboardWidgetAllowed,
  parseDashboardWidget,
  type DashboardDocument,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import { isDeepStrictEqual } from "node:util";
import * as z from "zod";
import { ValidationError } from "../errors.js";
import { GameMfdErrorMessage } from "./gameMfdErrors.js";

/** The input of a create and of a save: the full configuration */
export const gameMfdDashboardConfigurationInputSchema = z.object({
  name: dashboardNameSchema,
  accent_color: dashboardAccentColorSchema,
  spacing: dashboardSpacingSchema,
  document: dashboardDocumentInputSchema,
});

/**
 * The configuration of the database, without the name. A color or a spacing
 * that this release does not know gives the default, for example after a
 * rollback. The document keeps the widgets that this release does not know.
 */
const storedConfigurationSchema = z.object({
  accentColor: dashboardAccentColorSchema.catch(DEFAULT_DASHBOARD_ACCENT_COLOR),
  spacing: dashboardSpacingSchema.catch(DEFAULT_DASHBOARD_SPACING),
  document: dashboardDocumentSchema,
});

export type GameMfdDashboardConfiguration = Readonly<
  z.output<typeof storedConfigurationSchema>
>;

export const parseStoredGameMfdDashboard = (
  dashboard: Readonly<Record<keyof GameMfdDashboardConfiguration, unknown>>,
): GameMfdDashboardConfiguration => storedConfigurationSchema.parse(dashboard);

/** The editor can move a widget that this release does not know */
const withoutPosition = (widget: StoredDashboardWidget) => ({
  ...widget,
  x: 0,
  y: 0,
});

/**
 * The document to store. Each widget must be allowed, apart from a widget of
 * the previous document that stays the same or only moves: this release
 * possibly does not know it (see `StoredDashboardWidget`), or the sizes of
 * its type changed.
 *
 * @throws ValidationError (`GameMfdErrorMessage.WidgetNotAllowed`)
 */
export const toSavedDashboardDocument = (
  document: DashboardDocument,
  previousDocument: DashboardDocument | null,
): DashboardDocument => {
  const previousWidgets = new Map(
    previousDocument?.pages
      .flatMap((page) => page.widgets)
      .map((widget) => [widget.id, widget]),
  );

  const isStoredWidget = (widget: StoredDashboardWidget) => {
    const previousWidget = previousWidgets.get(widget.id);

    return (
      previousWidget !== undefined &&
      isDeepStrictEqual(
        withoutPosition(widget),
        withoutPosition(previousWidget),
      )
    );
  };

  return {
    ...document,
    pages: document.pages.map((page) => ({
      ...page,
      widgets: page.widgets.map((widget) => {
        if (!isDashboardWidgetAllowed(widget) && !isStoredWidget(widget))
          throw new ValidationError(GameMfdErrorMessage.WidgetNotAllowed);

        return parseDashboardWidget(widget) ?? widget;
      }),
    })),
  };
};
