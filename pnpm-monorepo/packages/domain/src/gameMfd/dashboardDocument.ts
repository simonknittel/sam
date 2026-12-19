import * as z from "zod";
import { isHoldTimeAllowed } from "../remoteControlProgram/actionRequests.js";
import {
  CapabilityId,
  STATE_CAPABILITY_IDS,
  type StateCapabilityId,
} from "../remoteControlProgram/catalog.js";
import { actionRequestContentSchema } from "../remoteControlProgram/protocol.js";
import { DashboardSituation } from "./dashboardSituations.js";
import {
  GAUGE_FIELDS,
  GaugeDisplay,
  GaugeFieldId,
  getGaugeDisplays,
} from "./gaugeFields.js";
import {
  CONTROL_DASHBOARD_WIDGET_TYPES,
  DASHBOARD_WIDGET_CAPABILITY_IDS,
  DASHBOARD_WIDGET_SIZES,
  DashboardWidgetType,
  DISPLAY_DASHBOARD_WIDGET_TYPES,
} from "./widgetCatalog.js";

/**
 * The configuration of a dashboard of the Game MFD: its name, its look, and
 * its pages with their widgets. SAM stores the pages as one JSON value. A
 * dashboard shares only this configuration, never the data of the game.
 */

export const DASHBOARD_DOCUMENT_VERSION = 1;

export const DASHBOARD_NAME_MAXIMUM_LENGTH = 64;
export const DASHBOARD_PAGE_NAME_MAXIMUM_LENGTH = 32;
export const DASHBOARD_WIDGET_LABEL_MAXIMUM_LENGTH = 32;
export const MAXIMUM_DASHBOARD_PAGES = 12;
export const MAXIMUM_DASHBOARD_PAGE_WIDGETS = 100;
/** How many dashboards a citizen can own */
export const MAXIMUM_OWNED_DASHBOARDS = 50;

/** The number of columns and rows of the grid of a page */
export const DASHBOARD_PAGE_LIMITS = {
  minimumColumns: 2,
  maximumColumns: 24,
  minimumRows: 2,
  maximumRows: 16,
} as const;

/**
 * The stored dashboards contain the values, thus they are immutable data. The
 * colors themselves belong to the design of the app.
 */
export enum DashboardAccentColor {
  Ice = "ice",
  Ion = "ion",
  Phosphor = "phosphor",
  Amber = "amber",
  Ember = "ember",
  Violet = "violet",
}

export const DEFAULT_DASHBOARD_ACCENT_COLOR = DashboardAccentColor.Ion;

/**
 * The spacing between the tiles on all pages of a dashboard. The values are
 * immutable data too. The app turns them into a part of the cell size.
 */
export enum DashboardSpacing {
  None = "none",
  Small = "small",
  Medium = "medium",
  Large = "large",
}

export const DEFAULT_DASHBOARD_SPACING = DashboardSpacing.Medium;

export const dashboardNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(DASHBOARD_NAME_MAXIMUM_LENGTH);

export const dashboardAccentColorSchema = z.enum(DashboardAccentColor);

export const dashboardSpacingSchema = z.enum(DashboardSpacing);

/** A random id that the editor makes. It is unique in its dashboard only. */
const elementIdSchema = z.uuid();

const WIDGET_POSITION = {
  id: elementIdSchema,
  /** The column of the left edge, from 0 */
  x: z
    .int()
    .min(0)
    .max(DASHBOARD_PAGE_LIMITS.maximumColumns - 1),
  /** The row of the upper edge, from 0 */
  y: z
    .int()
    .min(0)
    .max(DASHBOARD_PAGE_LIMITS.maximumRows - 1),
  /** In columns */
  width: z.int().min(1).max(DASHBOARD_PAGE_LIMITS.maximumColumns),
  /** In rows */
  height: z.int().min(1).max(DASHBOARD_PAGE_LIMITS.maximumRows),
};

const WIDGET_BASE = {
  ...WIDGET_POSITION,
  /** Null: the widget shows its own name */
  label: z
    .string()
    .trim()
    .min(1)
    .max(DASHBOARD_WIDGET_LABEL_MAXIMUM_LENGTH)
    .nullable(),
};

const controlWidgetSchema = z.strictObject({
  ...WIDGET_BASE,
  type: z.enum(CONTROL_DASHBOARD_WIDGET_TYPES),
  /** The widget shows the state, but has no controls */
  is_display_only: z.boolean(),
});

const displayWidgetSchema = z.strictObject({
  ...WIDGET_BASE,
  type: z.enum(DISPLAY_DASHBOARD_WIDGET_TYPES),
});

const gaugeWidgetSchema = z
  .strictObject({
    ...WIDGET_BASE,
    type: z.literal(DashboardWidgetType.Gauge),
    field_id: z.enum(GaugeFieldId),
    display: z.enum(GaugeDisplay),
  })
  .refine(
    ({ field_id, display }) => getGaugeDisplays(field_id).includes(display),
    { path: ["display"], error: "The display cannot show the field" },
  );

const actionWidgetSchema = z
  .strictObject({
    ...WIDGET_BASE,
    type: z.literal(DashboardWidgetType.Action),
    action_name: actionRequestContentSchema.shape.action_name,
    hold_milliseconds: actionRequestContentSchema.shape.hold_milliseconds,
  })
  .refine(
    ({ action_name, hold_milliseconds }) =>
      isHoldTimeAllowed(action_name, hold_milliseconds),
    { path: ["hold_milliseconds"], error: "The action is not holdable" },
  );

const pageSwitcherWidgetSchema = z.strictObject({
  ...WIDGET_BASE,
  type: z.literal(DashboardWidgetType.PageSwitcher),
  /** The tabs, in this order */
  page_ids: z.array(elementIdSchema).min(1).max(MAXIMUM_DASHBOARD_PAGES),
});

const dashboardWidgetSchema = z.discriminatedUnion("type", [
  controlWidgetSchema,
  displayWidgetSchema,
  gaugeWidgetSchema,
  actionWidgetSchema,
  pageSwitcherWidgetSchema,
]);

/** A widget that this release of SAM knows */
export type DashboardWidget = z.infer<typeof dashboardWidgetSchema>;

const MAXIMUM_WIDGET_TYPE_LENGTH = 64;

/**
 * A widget as the document has it. Possibly this release does not know it,
 * for example after a rollback, or when its action is no longer in the list
 * of the game. The other fields stay as they are, thus a save does not lose
 * them.
 */
const storedDashboardWidgetSchema = z.looseObject({
  ...WIDGET_POSITION,
  type: z.string().min(1).max(MAXIMUM_WIDGET_TYPE_LENGTH),
});

export type StoredDashboardWidget = z.infer<typeof storedDashboardWidgetSchema>;

/**
 * The widget with its settings. Null for a widget that this release does not
 * know: the app shows a placeholder.
 */
export const parseDashboardWidget = (
  widget: StoredDashboardWidget,
): DashboardWidget | null => {
  const result = dashboardWidgetSchema.safeParse(widget);
  return result.success ? result.data : null;
};

const isSizeAllowed = ({ type, width, height }: DashboardWidget) => {
  const { minimum, maximum } = DASHBOARD_WIDGET_SIZES[type];

  return (
    width >= minimum.width &&
    width <= maximum.width &&
    height >= minimum.height &&
    height <= maximum.height
  );
};

/**
 * Whether a user can add the widget or change it to this state. The read does
 * not check the size, thus a stored widget stays when the sizes of its type
 * change.
 */
export const isDashboardWidgetAllowed = (widget: StoredDashboardWidget) => {
  const parsedWidget = parseDashboardWidget(widget);
  return parsedWidget !== null && isSizeAllowed(parsedWidget);
};

const dashboardPageSchema = z.strictObject({
  id: elementIdSchema,
  name: z.string().trim().min(1).max(DASHBOARD_PAGE_NAME_MAXIMUM_LENGTH),
  columns: z
    .int()
    .min(DASHBOARD_PAGE_LIMITS.minimumColumns)
    .max(DASHBOARD_PAGE_LIMITS.maximumColumns),
  rows: z
    .int()
    .min(DASHBOARD_PAGE_LIMITS.minimumRows)
    .max(DASHBOARD_PAGE_LIMITS.maximumRows),
  /** The automatic switching opens the page in these situations */
  situations: z
    .array(z.enum(DashboardSituation))
    .max(Object.values(DashboardSituation).length),
  widgets: z
    .array(storedDashboardWidgetSchema)
    .max(MAXIMUM_DASHBOARD_PAGE_WIDGETS),
});

export type DashboardPage = z.infer<typeof dashboardPageSchema>;

/** The document of the database. A save needs `dashboardDocumentInputSchema`. */
export const dashboardDocumentSchema = z.strictObject({
  version: z.literal(DASHBOARD_DOCUMENT_VERSION),
  pages: z.array(dashboardPageSchema).min(1).max(MAXIMUM_DASHBOARD_PAGES),
});

export type DashboardDocument = z.infer<typeof dashboardDocumentSchema>;

const hasDuplicates = (values: readonly unknown[]) =>
  new Set(values).size !== values.length;

const isInsidePage = (
  { columns, rows }: DashboardPage,
  { x, y, width, height }: StoredDashboardWidget,
) => x + width <= columns && y + height <= rows;

const isOverlapping = (
  first: StoredDashboardWidget,
  second: StoredDashboardWidget,
) =>
  first.x < second.x + second.width &&
  second.x < first.x + first.width &&
  first.y < second.y + second.height &&
  second.y < first.y + first.height;

const getPageProblem = (page: DashboardPage): string | null => {
  if (!page.widgets.every((widget) => isInsidePage(page, widget)))
    return "A widget is outside of the grid";

  return page.widgets.some((widget, index) =>
    page.widgets.slice(index + 1).some((other) => isOverlapping(widget, other)),
  )
    ? "The widgets overlap"
    : null;
};

/** The rules between the elements of the document */
const getDocumentProblem = ({ pages }: DashboardDocument): string | null => {
  const pageIds = pages.map((page) => page.id);
  const widgets = pages.flatMap((page) => page.widgets);

  if (hasDuplicates(pageIds)) return "Two pages have the same id";
  if (hasDuplicates(widgets.map((widget) => widget.id)))
    return "Two widgets have the same id";
  if (hasDuplicates(pages.flatMap((page) => page.situations)))
    return "A situation opens more than one page";

  for (const widget of widgets) {
    const parsedWidget = parseDashboardWidget(widget);
    if (parsedWidget?.type !== DashboardWidgetType.PageSwitcher) continue;

    if (hasDuplicates(parsedWidget.page_ids))
      return "A page switcher has two tabs of the same page";
    if (!parsedWidget.page_ids.every((pageId) => pageIds.includes(pageId)))
      return "A page switcher has a tab of a page that does not exist";
  }

  return null;
};

/**
 * The document of a create or a save. `isDashboardWidgetAllowed()` checks the
 * settings and the size of each widget, because a save can keep a stored
 * widget that this release does not know.
 */
export const dashboardDocumentInputSchema = dashboardDocumentSchema.superRefine(
  (document, refinement) => {
    document.pages.forEach((page, index) => {
      const problem = getPageProblem(page);
      if (problem !== null)
        refinement.addIssue({
          code: "custom",
          path: ["pages", index, "widgets"],
          message: problem,
        });
    });

    const problem = getDocumentProblem(document);
    if (problem !== null)
      refinement.addIssue({
        code: "custom",
        path: ["pages"],
        message: problem,
      });
  },
);

/** The states that the situation needs (see `getDashboardSituation()`) */
const SITUATION_CAPABILITY_IDS: readonly StateCapabilityId[] = [
  CapabilityId.PlayerStatus,
  CapabilityId.GameSession,
];

const getWidgetCapabilityIds = (
  widget: DashboardWidget,
): readonly StateCapabilityId[] =>
  widget.type === DashboardWidgetType.Gauge
    ? [GAUGE_FIELDS[widget.field_id].capabilityId]
    : DASHBOARD_WIDGET_CAPABILITY_IDS[widget.type];

/**
 * The states that the widgets and the automatic switching of the dashboard
 * need, in the order of the catalog. Empty for a dashboard with only actions
 * and page switchers.
 */
export const listDashboardCapabilityIds = ({
  pages,
}: DashboardDocument): StateCapabilityId[] => {
  const capabilityIds = new Set(
    pages.flatMap((page) => [
      ...(page.situations.length > 0 ? SITUATION_CAPABILITY_IDS : []),
      ...page.widgets.flatMap((widget) => {
        const parsedWidget = parseDashboardWidget(widget);
        return parsedWidget ? getWidgetCapabilityIds(parsedWidget) : [];
      }),
    ]),
  );

  return STATE_CAPABILITY_IDS.filter((capabilityId) =>
    capabilityIds.has(capabilityId),
  );
};
