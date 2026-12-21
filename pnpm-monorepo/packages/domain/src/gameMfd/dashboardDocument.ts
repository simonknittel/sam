import * as z from "zod";
import { RECORD_ID_PATTERN } from "../recordId.js";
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

/** The settings of the free gauge and of a gauge cell of a group widget */
const GAUGE_SETTINGS = {
  field_id: z.enum(GaugeFieldId, "The gauge field does not exist"),
  display: z.enum(GaugeDisplay),
};

const checkGaugeDisplay = (
  { field_id, display }: { field_id: GaugeFieldId; display: GaugeDisplay },
  refinement: z.RefinementCtx,
) => {
  const displays = getGaugeDisplays(field_id);
  if (!displays.includes(display))
    refinement.addIssue({
      code: "custom",
      path: ["display"],
      message: `The field ${field_id} has only these displays: ${displays.join(", ")}`,
    });
};

/** The settings of the action key and of an action cell of a group widget */
const ACTION_SETTINGS = {
  action_name: z.enum(GAME_ACTION_NAMES, "The action does not exist"),
  hold_milliseconds: actionRequestContentSchema.shape.hold_milliseconds,
};

const checkHoldTime = (
  {
    action_name,
    hold_milliseconds,
  }: { action_name: string; hold_milliseconds: number | null },
  refinement: z.RefinementCtx,
) => {
  if (!isHoldTimeAllowed(action_name, hold_milliseconds))
    refinement.addIssue({
      code: "custom",
      path: ["hold_milliseconds"],
      message: "The action is not holdable",
    });
};

const gaugeWidgetSchema = z
  .strictObject({
    ...WIDGET_BASE,
    type: z.literal(DashboardWidgetType.Gauge),
    ...GAUGE_SETTINGS,
  })
  .superRefine(checkGaugeDisplay);

const actionWidgetSchema = z
  .strictObject({
    ...WIDGET_BASE,
    type: z.literal(DashboardWidgetType.Action),
    ...ACTION_SETTINGS,
  })
  .superRefine(checkHoldTime);

const pageSwitcherWidgetSchema = z.strictObject({
  ...WIDGET_BASE,
  type: z.literal(DashboardWidgetType.PageSwitcher),
  /** The tabs, in this order */
  page_ids: z.array(elementIdSchema).min(1).max(MAXIMUM_DASHBOARD_PAGES),
});

/**
 * Which citizens a group widget lists. The values are immutable data. Each
 * source lists only the citizens who share with the viewer (see
 * `docs/architecture/game-mfd.md`).
 */
export enum DashboardGroupSource {
  /** Each citizen who shares the live data with the viewer */
  Everyone = "everyone",
  /** Of these, the citizens whose game sends data now */
  Online = "online",
  /** Of these, the citizens on the shard of the viewer */
  SameShard = "same_shard",
  /** The citizens of `citizen_ids`, in this order */
  Selection = "selection",
}

/** How a group widget arranges its citizens. The values are immutable data. */
export enum DashboardGroupLayout {
  /** One row per citizen */
  Rows = "rows",
  /** One card per citizen, in a grid */
  Cards = "cards",
  /** One column per citizen */
  Columns = "columns",
  /** One tile with one cell per citizen, in a grid */
  Tiles = "tiles",
}

/** What a cell of a group widget shows. The values are immutable data. */
export enum DashboardGroupCellKind {
  /** One value, like the free gauge */
  Gauge = "gauge",
  /** One action, like the action key */
  Action = "action",
}

/** With the viewer. All citizens of a group widget always fit into it. */
export const MAXIMUM_DASHBOARD_GROUP_ENTRIES = 20;
export const MAXIMUM_DASHBOARD_GROUP_CELLS = 6;

const groupCellSchema = z.discriminatedUnion(
  "kind",
  [
    z
      .strictObject({
        kind: z.literal(DashboardGroupCellKind.Gauge),
        ...GAUGE_SETTINGS,
      })
      .superRefine(checkGaugeDisplay),
    z
      .strictObject({
        kind: z.literal(DashboardGroupCellKind.Action),
        ...ACTION_SETTINGS,
      })
      .superRefine(checkHoldTime),
  ],
  "The kind of the cell does not exist",
);

export type DashboardGroupCell = z.infer<typeof groupCellSchema>;

const groupWidgetSchema = z
  .strictObject({
    ...WIDGET_BASE,
    type: z.literal(DashboardWidgetType.Group),
    source: z.enum(DashboardGroupSource),
    /** The selection, in its order. Empty with a different source. */
    citizen_ids: z
      .array(z.string().regex(RECORD_ID_PATTERN, "The citizen id is not valid"))
      .max(MAXIMUM_DASHBOARD_GROUP_ENTRIES),
    /** The viewer is the first citizen of the list */
    includes_viewer: z.boolean(),
    layout: z.enum(DashboardGroupLayout),
    /** The same cells for each citizen, in this order */
    cells: z.array(groupCellSchema).min(1).max(MAXIMUM_DASHBOARD_GROUP_CELLS),
    /** An ALL key for each action cell */
    has_all_keys: z.boolean(),
  })
  .superRefine(
    ({ source, citizen_ids, includes_viewer, layout, cells }, refinement) => {
      const addIssue = (path: PropertyKey[], message: string) =>
        refinement.addIssue({ code: "custom", path, message });

      if (source === DashboardGroupSource.Selection && citizen_ids.length <= 0)
        addIssue(
          ["citizen_ids"],
          "The source selection needs at least one citizen",
        );
      if (source !== DashboardGroupSource.Selection && citizen_ids.length > 0)
        addIssue(["citizen_ids"], "Only the source selection has citizen ids");
      if (
        citizen_ids.length + (includes_viewer ? 1 : 0) >
        MAXIMUM_DASHBOARD_GROUP_ENTRIES
      )
        addIssue(
          ["citizen_ids"],
          `A group widget lists at most ${MAXIMUM_DASHBOARD_GROUP_ENTRIES} citizens, the viewer included`,
        );
      citizen_ids.forEach((citizenId, index) => {
        if (citizen_ids.indexOf(citizenId) < index)
          addIssue(
            ["citizen_ids", index],
            "The citizen is already in the selection",
          );
      });
      if (layout === DashboardGroupLayout.Tiles && cells.length !== 1)
        addIssue(["cells"], "The layout tiles has exactly one cell");
    },
  );

export const dashboardWidgetSchema = z.discriminatedUnion(
  "type",
  [
    controlWidgetSchema,
    displayWidgetSchema,
    gaugeWidgetSchema,
    actionWidgetSchema,
    pageSwitcherWidgetSchema,
    groupWidgetSchema,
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

/** A cell needs the states of the widget with the same settings */
const getGroupCellCapabilityIds = (
  cell: DashboardGroupCell,
): readonly StateCapabilityId[] => {
  const { kind } = cell;
  switch (kind) {
    case DashboardGroupCellKind.Gauge:
      return [GAUGE_FIELDS[cell.field_id].capabilityId];
    case DashboardGroupCellKind.Action:
      return DASHBOARD_WIDGETS[DashboardWidgetType.Action].capabilityIds;
    default:
      throw new Error(`Unknown kind of a cell: ${kind satisfies never}`);
  }
};

const getWidgetCapabilityIds = (
  widget: DashboardWidget,
): readonly StateCapabilityId[] => {
  if (hasDashboardWidgetSettings(widget, DashboardWidgetSettings.Gauge))
    return [GAUGE_FIELDS[widget.field_id].capabilityId];
  if (hasDashboardWidgetSettings(widget, DashboardWidgetSettings.Group))
    return widget.cells.flatMap(getGroupCellCapabilityIds);
  return DASHBOARD_WIDGETS[widget.type].capabilityIds;
};

const sortCapabilityIds = (capabilityIds: Iterable<StateCapabilityId>) => {
  const set = new Set(capabilityIds);
  return STATE_CAPABILITY_IDS.filter((capabilityId) => set.has(capabilityId));
};

const listKnownWidgets = (page: DashboardPage) =>
  page.widgets.flatMap((widget) => {
    const parsedWidget = parseDashboardWidget(widget);
    return parsedWidget ? [parsedWidget] : [];
  });

/**
 * The own states that the dashboard needs, in the order of the catalog. A
 * group widget can list the viewer, thus its cells count too.
 */
export const listDashboardCapabilityIds = ({
  pages,
}: DashboardDocument): StateCapabilityId[] =>
  sortCapabilityIds([
    ...REQUIRED_CAPABILITY_IDS,
    ...pages.flatMap(listKnownWidgets).flatMap(getWidgetCapabilityIds),
  ]);

export type DashboardGroupWidget =
  DashboardWidgetWithSettings<DashboardWidgetSettings.Group>;

/** The group widgets of a page that this release knows */
export const listDashboardGroupWidgets = (
  page: DashboardPage,
): DashboardGroupWidget[] =>
  listKnownWidgets(page).filter((widget) =>
    hasDashboardWidgetSettings(widget, DashboardWidgetSettings.Group),
  );

/**
 * The states of the other citizens that the group widgets show, in the order
 * of the catalog. Empty without a group widget. `game_session` tells when the
 * game of a citizen is in the main menu or in a loading screen: then the last
 * values of the universe are no longer correct.
 */
export const listDashboardGroupCapabilityIds = (
  widgets: readonly DashboardGroupWidget[],
): StateCapabilityId[] =>
  widgets.length <= 0
    ? []
    : sortCapabilityIds([
        CapabilityId.GameSession,
        ...widgets.flatMap(getWidgetCapabilityIds),
      ]);

/** The selected citizens of all group widgets of the document, each once */
export const listDashboardGroupCitizenIds = ({
  pages,
}: DashboardDocument): string[] => [
  ...new Set(
    pages
      .flatMap(listDashboardGroupWidgets)
      .flatMap((widget) => widget.citizen_ids),
  ),
];
