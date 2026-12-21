import {
  dashboardDocumentInputSchema,
  dashboardDocumentSchema,
  dashboardNameSchema,
  dashboardSpacingSchema,
  DashboardWidgetSettings,
  DEFAULT_DASHBOARD_SPACING,
  describeDashboardWidget,
  hasDashboardWidgetSettings,
  listDashboardGroupCitizenIds,
  listDashboardWidgetProblems,
  parseDashboardWidget,
  type DashboardDocument,
  type DashboardDocumentProblem,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import { isDeepStrictEqual } from "node:util";
import * as z from "zod";
import type { ApplicationContext } from "../context.js";
import { ValidationError } from "../errors.js";
import { GameMfdErrorMessage } from "./gameMfdErrors.js";
import { findGameMfdGroupCitizens } from "./gameMfdGroupCitizens.js";

/** The fields of a create and of a save */
export const gameMfdDashboardConfigurationInputSchema = z.object({
  name: dashboardNameSchema,
  spacing: dashboardSpacingSchema.describe(
    "The spacing between the tiles on all pages.",
  ),
  document: dashboardDocumentInputSchema.describe(
    "All pages with all their widgets. A page is a grid of square cells: x and y count from 0 from the upper left corner, and the widgets must not overlap. The id of each page and of each widget is a random UUID. Each widget also needs label (null: the widget keeps its own title) and the settings of its type, and can have accent_color (without it: default_accent_color), see get_game_mfd_catalog.",
  ),
});

/**
 * The configuration of the database, without the name. A spacing that this
 * release does not know gives the default, for example after a rollback. The
 * document keeps the widgets that this release does not know.
 */
const storedConfigurationSchema = z.object({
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
 * The selected citizens that a save can keep: the existing citizens, and
 * the citizens of the previous document. The account of a stored citizen
 * can be deleted in the meantime: the read then leaves it out of the list.
 */
const findAllowedGroupCitizenIds = async (
  context: ApplicationContext,
  document: DashboardDocument,
  previousDocument: DashboardDocument | null,
): Promise<ReadonlySet<string>> => {
  const storedCitizenIds = new Set(
    previousDocument ? listDashboardGroupCitizenIds(previousDocument) : [],
  );
  const existingCitizens = await findGameMfdGroupCitizens(
    context,
    listDashboardGroupCitizenIds(document).filter(
      (citizenId) => !storedCitizenIds.has(citizenId),
    ),
  );

  return storedCitizenIds.union(new Set(existingCitizens.map(({ id }) => id)));
};

const listGroupCitizenProblems = (
  widget: StoredDashboardWidget,
  allowedCitizenIds: ReadonlySet<string>,
): DashboardDocumentProblem[] => {
  const parsedWidget = parseDashboardWidget(widget);
  if (
    !parsedWidget ||
    !hasDashboardWidgetSettings(parsedWidget, DashboardWidgetSettings.Group)
  )
    return [];

  return parsedWidget.citizen_ids.flatMap((citizenId, index) =>
    allowedCitizenIds.has(citizenId)
      ? []
      : [
          {
            path: ["citizen_ids", index],
            message: `The citizen ${citizenId} does not exist or is deleted. Use the id of an existing citizen.`,
          },
        ],
  );
};

/**
 * The document to store. Each widget must be allowed, apart from a widget of
 * the previous document that stays the same or only moves: this release
 * possibly does not know it (see `StoredDashboardWidget`), or the sizes of
 * its type changed. Each selected citizen of a group widget must exist (see
 * `findAllowedGroupCitizenIds()`).
 *
 * @throws ValidationError (`GameMfdErrorMessage.WidgetNotAllowed`) with all
 * problems as its details
 */
export const toSavedDashboardDocument = async (
  context: ApplicationContext,
  document: DashboardDocument,
  previousDocument: DashboardDocument | null,
): Promise<DashboardDocument> => {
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

  const allowedCitizenIds = await findAllowedGroupCitizenIds(
    context,
    document,
    previousDocument,
  );

  const details = document.pages.flatMap((page, pageIndex) =>
    page.widgets.flatMap((widget, widgetIndex) =>
      isStoredWidget(widget)
        ? []
        : [
            ...listDashboardWidgetProblems(widget),
            ...listGroupCitizenProblems(widget, allowedCitizenIds),
          ].map(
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
