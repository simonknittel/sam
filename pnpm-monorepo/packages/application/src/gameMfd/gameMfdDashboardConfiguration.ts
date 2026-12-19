import {
  dashboardAccentColorSchema,
  dashboardDocumentInputSchema,
  dashboardDocumentSchema,
  dashboardNameSchema,
  dashboardSpacingSchema,
  DEFAULT_DASHBOARD_ACCENT_COLOR,
  DEFAULT_DASHBOARD_SPACING,
  describeDashboardWidget,
  listDashboardWidgetProblems,
  parseDashboardWidget,
  type DashboardDocument,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import { isDeepStrictEqual } from "node:util";
import * as z from "zod";
import { ValidationError } from "../errors.js";
import { GameMfdErrorMessage } from "./gameMfdErrors.js";

/** The fields of a create and of a save */
export const gameMfdDashboardConfigurationInputSchema = z.object({
  name: dashboardNameSchema,
  accent_color: dashboardAccentColorSchema,
  spacing: dashboardSpacingSchema.describe(
    "The spacing between the tiles on all pages.",
  ),
  document: dashboardDocumentInputSchema.describe(
    "All pages with all their widgets. A page is a grid of square cells: x and y count from 0 from the upper left corner, and the widgets must not overlap. The id of each page and of each widget is a random UUID. Each widget also needs label (null: the widget keeps its own title) and the settings of its type, see get_game_mfd_catalog.",
  ),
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
 * @throws ValidationError (`GameMfdErrorMessage.WidgetNotAllowed`) with all
 * problems as its details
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

  const details = document.pages.flatMap((page, pageIndex) =>
    page.widgets.flatMap((widget, widgetIndex) =>
      isStoredWidget(widget)
        ? []
        : listDashboardWidgetProblems(widget).map(
            ({ path, message }) =>
              `${["document", "pages", pageIndex, "widgets", widgetIndex, ...path].join(".")} (${describeDashboardWidget(widget, page)}): ${message}`,
          ),
    ),
  );
  if (details.length > 0)
    throw new ValidationError(GameMfdErrorMessage.WidgetNotAllowed, {
      details,
    });

  return {
    ...document,
    pages: document.pages.map((page) => ({
      ...page,
      widgets: page.widgets.map(
        (widget) => parseDashboardWidget(widget) ?? widget,
      ),
    })),
  };
};
