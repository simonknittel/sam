import * as z from "zod";
import { isHoldTimeAllowed } from "../remoteControlProgram/actionRequests.js";
import {
  CapabilityId,
  STATE_CAPABILITY_IDS,
  type StateCapabilityId,
} from "../remoteControlProgram/catalog.js";
import { GAME_ACTION_NAMES } from "../remoteControlProgram/gameActions.js";
import { actionRequestContentSchema } from "../remoteControlProgram/protocol.js";
import { DashboardSituation } from "./dashboardSituations.js";
import {
  GAUGE_FIELDS,
  GaugeDisplay,
  GaugeFieldId,
  getGaugeDisplays,
} from "./gaugeFields.js";
import {
  DASHBOARD_WIDGETS,
  DashboardWidgetSettings,
  DashboardWidgetType,
  listDashboardWidgetTypes,
  type DashboardWidgetSize,
  type DashboardWidgetTypeWithSettings,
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
 * The accent color of a widget. The stored dashboards contain the values,
 * thus they are immutable data. The colors themselves belong to the design of
 * the app.
 */
export enum DashboardAccentColor {
  Sinister = "sinister",
  Ice = "ice",
  Ion = "ion",
  Phosphor = "phosphor",
  Amber = "amber",
  Ember = "ember",
  Violet = "violet",
}

export const DEFAULT_DASHBOARD_ACCENT_COLOR = DashboardAccentColor.Sinister;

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
  accent_color: z
    .enum(DashboardAccentColor)
    .default(DEFAULT_DASHBOARD_ACCENT_COLOR),
};

const controlWidgetSchema = z.strictObject({
  ...WIDGET_BASE,
  type: z.enum(listDashboardWidgetTypes(DashboardWidgetSettings.Control)),
  /** The widget shows the state, but has no controls */
  is_display_only: z.boolean(),
});

const displayWidgetSchema = z.strictObject({
  ...WIDGET_BASE,
  type: z.enum(listDashboardWidgetTypes(DashboardWidgetSettings.None)),
});

const gaugeWidgetSchema = z
  .strictObject({
    ...WIDGET_BASE,
    type: z.literal(DashboardWidgetType.Gauge),
    field_id: z.enum(GaugeFieldId, "The gauge field does not exist"),
    display: z.enum(GaugeDisplay),
  })
  .superRefine(({ field_id, display }, refinement) => {
    const displays = getGaugeDisplays(field_id);
    if (!displays.includes(display))
      refinement.addIssue({
        code: "custom",
        path: ["display"],
        message: `The field ${field_id} has only these displays: ${displays.join(", ")}`,
      });
  });

const actionWidgetSchema = z
  .strictObject({
    ...WIDGET_BASE,
    type: z.literal(DashboardWidgetType.Action),
    action_name: z.enum(GAME_ACTION_NAMES, "The action does not exist"),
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

export const dashboardWidgetSchema = z.discriminatedUnion(
  "type",
  [
    controlWidgetSchema,
    displayWidgetSchema,
    gaugeWidgetSchema,
    actionWidgetSchema,
    pageSwitcherWidgetSchema,
  ],
  "The type of the widget does not exist",
);

/** A widget that this release of SAM knows */
export type DashboardWidget = z.infer<typeof dashboardWidgetSchema>;

/** The widgets with one kind of settings */
export type DashboardWidgetWithSettings<
  Settings extends DashboardWidgetSettings,
> = Extract<
  DashboardWidget,
  { readonly type: DashboardWidgetTypeWithSettings<Settings> }
>;

export const hasDashboardWidgetSettings = <
  Settings extends DashboardWidgetSettings,
>(
  widget: DashboardWidget,
  settings: Settings,
): widget is DashboardWidgetWithSettings<Settings> =>
  DASHBOARD_WIDGETS[widget.type].settings === settings;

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

/**
 * A rule that a document breaks. The text is English and tells what is
 * allowed, so that an AI agent can correct the document.
 */
export interface DashboardDocumentProblem {
  /** The position in the checked value, for example `pages`, 0, `widgets`, 2 */
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

const listSizeProblems = ({
  type,
  width,
  height,
}: DashboardWidget): DashboardDocumentProblem[] => {
  const { minimum, maximum } = DASHBOARD_WIDGETS[type].sizes;
  const problems: DashboardDocumentProblem[] = [];

  if (width < minimum.width || width > maximum.width)
    problems.push({
      path: ["width"],
      message: `The type ${type} has a width of ${minimum.width} to ${maximum.width} columns`,
    });
  if (height < minimum.height || height > maximum.height)
    problems.push({
      path: ["height"],
      message: `The type ${type} has a height of ${minimum.height} to ${maximum.height} rows`,
    });

  return problems;
};

/**
 * Why a user cannot add the widget or change it to this state: its type, its
 * settings or its size. The read does not check the size, thus a stored
 * widget stays when the sizes of its type change.
 */
export const listDashboardWidgetProblems = (
  widget: StoredDashboardWidget,
): DashboardDocumentProblem[] => {
  const result = dashboardWidgetSchema.safeParse(widget);

  return result.success
    ? listSizeProblems(result.data)
    : result.error.issues.map(({ path, message }) => ({ path, message }));
};

/** See `listDashboardWidgetProblems()` */
export const isDashboardWidgetAllowed = (widget: StoredDashboardWidget) =>
  listDashboardWidgetProblems(widget).length <= 0;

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

/** The items with the key of an item before them */
const listRepeatedItems = <Item>(
  items: readonly Item[],
  getKey: (item: Item) => string,
): Item[] => {
  const keys = new Set<string>();

  return items.filter((item) => {
    const key = getKey(item);
    if (keys.has(key)) return true;

    keys.add(key);
    return false;
  });
};

/** The cells of a widget: `x` and `y` are its upper left corner, from 0 */
export interface DashboardWidgetPlace extends DashboardWidgetSize {
  readonly x: number;
  readonly y: number;
}

export const isInsideDashboardPage = (
  { columns, rows }: DashboardPage,
  { x, y, width, height }: DashboardWidgetPlace,
) => x >= 0 && y >= 0 && x + width <= columns && y + height <= rows;

export const isDashboardWidgetOverlapping = (
  first: DashboardWidgetPlace,
  second: DashboardWidgetPlace,
) =>
  first.x < second.x + second.width &&
  second.x < first.x + first.width &&
  first.y < second.y + second.height &&
  second.y < first.y + first.height;

/** Names the widget in the text of a problem */
export const describeDashboardWidget = (
  { type, id }: StoredDashboardWidget,
  page: DashboardPage,
) => `${type} widget ${id} on the page "${page.name}"`;

const getPositionProblem = (
  page: DashboardPage,
  widgetIndex: number,
): string | null => {
  const widget = page.widgets[widgetIndex]!;
  if (!isInsideDashboardPage(page, widget))
    return `The ${describeDashboardWidget(widget, page)} ends at column ${widget.x + widget.width} and row ${widget.y + widget.height}, but the page has ${page.columns} columns and ${page.rows} rows`;

  const overlappedWidget = page.widgets
    .slice(0, widgetIndex)
    .find((other) => isDashboardWidgetOverlapping(widget, other));

  return overlappedWidget
    ? `The ${describeDashboardWidget(widget, page)} overlaps the ${overlappedWidget.type} widget ${overlappedWidget.id}`
    : null;
};

/** The rules between the elements of the document */
const listDocumentProblems = ({
  pages,
}: DashboardDocument): DashboardDocumentProblem[] => {
  const pageEntries = pages.map((page, index) => ({
    page,
    path: ["pages", index],
  }));
  const widgetEntries = pageEntries.flatMap(({ page, path }) =>
    page.widgets.map((widget, index) => ({
      widget,
      page,
      index,
      path: [...path, "widgets", index],
    })),
  );
  const situationEntries = pageEntries.flatMap(({ page, path }) =>
    page.situations.map((situation, index) => ({
      situation,
      path: [...path, "situations", index],
    })),
  );
  const tabEntries = widgetEntries.flatMap(({ widget, page, path }) => {
    const parsedWidget = parseDashboardWidget(widget);

    return parsedWidget?.type === DashboardWidgetType.PageSwitcher
      ? parsedWidget.page_ids.map((pageId, index) => ({
          pageId,
          widget,
          page,
          path: [...path, "page_ids", index],
        }))
      : [];
  });
  const pageIds = new Set(pages.map((page) => page.id));

  return [
    ...widgetEntries.flatMap(({ page, index, path }) => {
      const message = getPositionProblem(page, index);
      return message === null ? [] : [{ path, message }];
    }),
    ...listRepeatedItems(pageEntries, ({ page }) => page.id).map(
      ({ page, path }) => ({
        path: [...path, "id"],
        message: `The page "${page.name}" has the id of a page before it`,
      }),
    ),
    ...listRepeatedItems(widgetEntries, ({ widget }) => widget.id).map(
      ({ widget, page, path }) => ({
        path: [...path, "id"],
        message: `The ${describeDashboardWidget(widget, page)} has the id of a widget before it`,
      }),
    ),
    ...listRepeatedItems(situationEntries, ({ situation }) => situation).map(
      ({ situation, path }) => ({
        path,
        message: `The situation ${situation} already opens a page before this page`,
      }),
    ),
    ...listRepeatedItems(
      tabEntries,
      ({ widget, pageId }) => `${widget.id} ${pageId}`,
    ).map(({ widget, page, path }) => ({
      path,
      message: `The ${describeDashboardWidget(widget, page)} already has a tab of this page`,
    })),
    ...tabEntries
      .filter(({ pageId }) => !pageIds.has(pageId))
      .map(({ widget, page, path }) => ({
        path,
        message: `The ${describeDashboardWidget(widget, page)} has a tab of a page that does not exist`,
      })),
  ];
};

/**
 * The document of a create or a save. `listDashboardWidgetProblems()` checks
 * the settings and the size of each widget, because a save can keep a stored
 * widget that this release does not know.
 */
export const dashboardDocumentInputSchema = dashboardDocumentSchema.superRefine(
  (document, refinement) => {
    for (const { path, message } of listDocumentProblems(document))
      refinement.addIssue({ code: "custom", path: [...path], message });
  },
);

/**
 * Each dashboard needs these states, also without a widget that shows them:
 * they tell whether the game is connected, and they give the situation (see
 * `getDashboardSituation()`).
 */
const REQUIRED_CAPABILITY_IDS: readonly StateCapabilityId[] = [
  CapabilityId.PlayerStatus,
  CapabilityId.GameSession,
];

const getWidgetCapabilityIds = (
  widget: DashboardWidget,
): readonly StateCapabilityId[] =>
  widget.type === DashboardWidgetType.Gauge
    ? [GAUGE_FIELDS[widget.field_id].capabilityId]
    : DASHBOARD_WIDGETS[widget.type].capabilityIds;

/** The states that the dashboard needs, in the order of the catalog */
export const listDashboardCapabilityIds = ({
  pages,
}: DashboardDocument): StateCapabilityId[] => {
  const capabilityIds = new Set([
    ...REQUIRED_CAPABILITY_IDS,
    ...pages.flatMap((page) =>
      page.widgets.flatMap((widget) => {
        const parsedWidget = parseDashboardWidget(widget);
        return parsedWidget ? getWidgetCapabilityIds(parsedWidget) : [];
      }),
    ),
  ]);

  return STATE_CAPABILITY_IDS.filter((capabilityId) =>
    capabilityIds.has(capabilityId),
  );
};
