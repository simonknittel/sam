import {
  DASHBOARD_DOCUMENT_VERSION,
  DASHBOARD_PAGE_LIMITS,
  DASHBOARD_TEMPLATES,
  DASHBOARD_WIDGETS,
  DashboardAccentColor,
  DashboardGroupLayout,
  DashboardGroupSource,
  DashboardSituation,
  DashboardSpacing,
  DashboardTemplateId,
  DashboardWidgetSettings,
  DashboardWidgetType,
  DEFAULT_DASHBOARD_ACCENT_COLOR,
  DEFAULT_DASHBOARD_SPACING,
  GAME_ACTION_CATEGORIES,
  GAME_ACTIONS,
  GAME_ACTIONS_CAPABILITY,
  GAUGE_FIELDS,
  GaugeFieldId,
  getGaugeDisplays,
  isDestructiveGameAction,
  MAXIMUM_DASHBOARD_GROUP_CELLS,
  MAXIMUM_DASHBOARD_GROUP_ENTRIES,
  MAXIMUM_DASHBOARD_PAGE_WIDGETS,
  MAXIMUM_DASHBOARD_PAGES,
  MAXIMUM_OWNED_DASHBOARDS,
  type DashboardWidget,
  type DashboardWidgetGroup,
  type DashboardWidgetSize,
  type DashboardWidgetWithSettings,
  type GameActionCategory,
  type GameActionName,
  type GaugeDisplay,
  type GaugeUnit,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { requireRemoteControlProgramOn } from "../remoteControlProgram/index.js";
import { withSpan } from "../withSpan.js";

export const getGameMfdCatalogInputSchema = z.strictObject({});

export interface GetGameMfdCatalogOutput {
  readonly templates: {
    readonly id: DashboardTemplateId;
    readonly name: string;
    readonly description: string;
    readonly pages: {
      readonly name: string;
      readonly columns: number;
      readonly rows: number;
    }[];
  }[];
  readonly widget_types: {
    readonly type: DashboardWidgetType;
    readonly name: string;
    readonly description: string;
    readonly group: DashboardWidgetGroup;
    readonly minimum_size: DashboardWidgetSize;
    readonly default_size: DashboardWidgetSize;
    readonly maximum_size: DashboardWidgetSize;
    readonly settings: DashboardWidgetSettings;
  }[];
  readonly widget_settings: {
    readonly settings: DashboardWidgetSettings;
    readonly fields: {
      readonly name: string;
      readonly description: string;
    }[];
  }[];
  readonly gauge_fields: {
    readonly id: GaugeFieldId;
    readonly name: string;
    readonly unit: GaugeUnit | null;
    readonly maximum: number | null;
    readonly displays: GaugeDisplay[];
  }[];
  readonly action_categories: {
    readonly category: GameActionCategory;
    readonly actions: {
      readonly name: GameActionName;
      readonly is_holdable: boolean;
      readonly is_destructive: boolean;
    }[];
  }[];
  readonly accent_colors: DashboardAccentColor[];
  readonly default_accent_color: DashboardAccentColor;
  readonly spacings: DashboardSpacing[];
  readonly default_spacing: DashboardSpacing;
  readonly situations: DashboardSituation[];
  readonly group_sources: DashboardGroupSource[];
  readonly group_layouts: DashboardGroupLayout[];
  readonly limits: {
    readonly document_version: number;
    readonly maximum_owned_dashboards: number;
    readonly maximum_pages: number;
    readonly maximum_page_widgets: number;
    readonly minimum_columns: number;
    readonly maximum_columns: number;
    readonly minimum_rows: number;
    readonly maximum_rows: number;
    readonly maximum_group_citizens: number;
    readonly maximum_group_cells: number;
  };
}

const GROUP_SOURCE_TEXTS: Readonly<Record<DashboardGroupSource, string>> = {
  [DashboardGroupSource.Everyone]: "each citizen who shares with the viewer",
  [DashboardGroupSource.Online]: "the citizens whose game sends data now",
  [DashboardGroupSource.SameShard]:
    'the citizens on the shard of the viewer. The viewer and the citizen need the game setting "Game Telemetry Debug Info"',
  [DashboardGroupSource.Selection]:
    "the citizens of citizen_ids, in this order",
};

const GROUP_LAYOUT_TEXTS: Readonly<Record<DashboardGroupLayout, string>> = {
  [DashboardGroupLayout.Rows]: "one row for each citizen",
  [DashboardGroupLayout.Cards]: "one card for each citizen, in a grid",
  [DashboardGroupLayout.Columns]: "one column for each citizen",
  [DashboardGroupLayout.Tiles]:
    "one small tile for each citizen, in a grid. It has exactly one cell",
};

/** For example `rows: one row for each citizen.` */
const describeValues = (texts: Readonly<Record<string, string>>) =>
  Object.entries(texts)
    .map(([value, text]) => `${value}: ${text}.`)
    .join(" ");

/** The fields that each widget has: its type, its position and its label */
type WidgetBaseField = keyof DashboardWidget;

/** The other fields */
const WIDGET_SETTINGS_FIELDS: {
  readonly [Settings in DashboardWidgetSettings]: Readonly<
    Record<
      Exclude<keyof DashboardWidgetWithSettings<Settings>, WidgetBaseField>,
      string
    >
  >;
} = {
  [DashboardWidgetSettings.None]: {},
  [DashboardWidgetSettings.Control]: {
    is_display_only:
      "true: the widget shows its state, but has no controls. false: the user also controls the ship with it. A small widget can have no space for all controls.",
  },
  [DashboardWidgetSettings.Gauge]: {
    field_id: "The id of a gauge field.",
    display: "One of the displays of the gauge field.",
  },
  [DashboardWidgetSettings.Action]: {
    action_name: "The name of an action.",
    hold_milliseconds: `null: a short press. For a holdable action also the time that the game holds it, 1 to ${GAME_ACTIONS_CAPABILITY.maximumHoldMilliseconds}.`,
  },
  [DashboardWidgetSettings.PageSwitcher]: {
    page_ids:
      "The ids of the pages of the dashboard that are tabs, in this order.",
  },
  [DashboardWidgetSettings.Group]: {
    source: `Which citizens the widget lists, one of group_sources. Besides the viewer (includes_viewer), it lists only the citizens who share their live data with the viewer: a valid live grant on player_status, location or game_session. Thus each viewer of a shared dashboard sees only the citizens who share with that viewer. The sources other than selection sort the citizens by the name. ${describeValues(GROUP_SOURCE_TEXTS)}`,
    citizen_ids: `With the source selection: 0 to ${MAXIMUM_DASHBOARD_GROUP_ENTRIES} different citizen ids from search_citizens_and_organizations, in the order of the list. An empty selection shows NO CITIZENS, or only the viewer. With each other source: an empty array. A selected citizen without a valid live grant for the viewer shows NO ACCESS. Thus a viewer of a shared dashboard can see NO ACCESS for a citizen whose data the owner sees.`,
    includes_viewer: `true: the viewer is the first citizen of the list, with the data and the actions of the own game. The viewer and citizen_ids together are at most ${MAXIMUM_DASHBOARD_GROUP_ENTRIES} citizens.`,
    layout: `How the widget arranges the citizens, one of group_layouts. ${describeValues(GROUP_LAYOUT_TEXTS)} The size of the widget only scales it: with more citizens, each citizen gets less space, thus all citizens always fit.`,
    cells: `The same cells for each citizen, in this order: 1 to ${MAXIMUM_DASHBOARD_GROUP_CELLS}, exactly 1 with the layout tiles. A gauge cell has kind "gauge", field_id and display, with the rules of the settings gauge. An action cell has kind "action", action_name and hold_milliseconds, with the rules of the settings action. A value that the citizen does not share with the viewer shows "–". An action cell sends the action to the game of its citizen. A citizen other than the viewer must give the action to the viewer with a grant for actions, else the key shows a lock.`,
    has_all_keys:
      "true: the widget also has an entry ALL with a key for each action cell. An ALL key sends the action to each listed citizen whose game is live and who gives the action to the viewer with a grant for actions. The viewer needs no grant. A destructive action also needs the long press there.",
  },
};

const CATALOG: GetGameMfdCatalogOutput = {
  templates: Object.values(DashboardTemplateId).map((id) => {
    const { name, description, pages } = DASHBOARD_TEMPLATES[id];

    return {
      id,
      name,
      description,
      pages: pages.map(({ name, columns, rows }) => ({ name, columns, rows })),
    };
  }),
  widget_types: Object.values(DashboardWidgetType).map((type) => {
    const { name, description, group, sizes, settings } =
      DASHBOARD_WIDGETS[type];

    return {
      type,
      name,
      description,
      group,
      minimum_size: sizes.minimum,
      default_size: sizes.default,
      maximum_size: sizes.maximum,
      settings,
    };
  }),
  widget_settings: Object.values(DashboardWidgetSettings).map((settings) => ({
    settings,
    fields: Object.entries<string>(WIDGET_SETTINGS_FIELDS[settings]).map(
      ([name, description]) => ({ name, description }),
    ),
  })),
  gauge_fields: Object.values(GaugeFieldId).map((id) => {
    const { name, unit, maximum } = GAUGE_FIELDS[id];

    return { id, name, unit, maximum, displays: [...getGaugeDisplays(id)] };
  }),
  action_categories: GAME_ACTION_CATEGORIES.map((category) => ({
    category,
    actions: GAME_ACTIONS.filter((action) => action.category === category).map(
      ({ name, holdable }) => ({
        name,
        is_holdable: holdable,
        is_destructive: isDestructiveGameAction(name),
      }),
    ),
  })),
  accent_colors: Object.values(DashboardAccentColor),
  default_accent_color: DEFAULT_DASHBOARD_ACCENT_COLOR,
  spacings: Object.values(DashboardSpacing),
  default_spacing: DEFAULT_DASHBOARD_SPACING,
  situations: Object.values(DashboardSituation),
  group_sources: Object.values(DashboardGroupSource),
  group_layouts: Object.values(DashboardGroupLayout),
  limits: {
    document_version: DASHBOARD_DOCUMENT_VERSION,
    maximum_owned_dashboards: MAXIMUM_OWNED_DASHBOARDS,
    maximum_pages: MAXIMUM_DASHBOARD_PAGES,
    maximum_page_widgets: MAXIMUM_DASHBOARD_PAGE_WIDGETS,
    minimum_columns: DASHBOARD_PAGE_LIMITS.minimumColumns,
    maximum_columns: DASHBOARD_PAGE_LIMITS.maximumColumns,
    minimum_rows: DASHBOARD_PAGE_LIMITS.minimumRows,
    maximum_rows: DASHBOARD_PAGE_LIMITS.maximumRows,
    maximum_group_citizens: MAXIMUM_DASHBOARD_GROUP_ENTRIES,
    maximum_group_cells: MAXIMUM_DASHBOARD_GROUP_CELLS,
  },
};

/**
 * All that a document of a dashboard can contain, from the same definitions
 * as the app. It contains no data of a user or of the game.
 *
 * @throws ForbiddenError the errors of `requireRemoteControlProgramOn()`
 */
export const getGameMfdCatalog = (
  context: ApplicationContext,
  actor: Actor,
): Promise<GetGameMfdCatalogOutput> =>
  withSpan(context, "getGameMfdCatalog", async () => {
    await requireRemoteControlProgramOn(context, actor);

    return CATALOG;
  });
