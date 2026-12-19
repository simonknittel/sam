import {
  DASHBOARD_DOCUMENT_VERSION,
  DASHBOARD_PAGE_LIMITS,
  DASHBOARD_TEMPLATES,
  DASHBOARD_WIDGETS,
  DashboardAccentColor,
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
import { withSpan } from "../withSpan.js";
import { requireGameMfdUse } from "./gameMfdDashboardAccess.js";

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
  readonly limits: {
    readonly document_version: number;
    readonly maximum_owned_dashboards: number;
    readonly maximum_pages: number;
    readonly maximum_page_widgets: number;
    readonly minimum_columns: number;
    readonly maximum_columns: number;
    readonly minimum_rows: number;
    readonly maximum_rows: number;
  };
}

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
  limits: {
    document_version: DASHBOARD_DOCUMENT_VERSION,
    maximum_owned_dashboards: MAXIMUM_OWNED_DASHBOARDS,
    maximum_pages: MAXIMUM_DASHBOARD_PAGES,
    maximum_page_widgets: MAXIMUM_DASHBOARD_PAGE_WIDGETS,
    minimum_columns: DASHBOARD_PAGE_LIMITS.minimumColumns,
    maximum_columns: DASHBOARD_PAGE_LIMITS.maximumColumns,
    minimum_rows: DASHBOARD_PAGE_LIMITS.minimumRows,
    maximum_rows: DASHBOARD_PAGE_LIMITS.maximumRows,
  },
};

/**
 * All that a document of a dashboard can contain, from the same definitions
 * as the app. It contains no data of a user or of the game.
 *
 * @throws ForbiddenError the errors of `requireGameMfdUse()`
 */
export const getGameMfdCatalog = (
  context: ApplicationContext,
  actor: Actor,
): Promise<GetGameMfdCatalogOutput> =>
  withSpan(context, "getGameMfdCatalog", async () => {
    await requireGameMfdUse(context, actor);

    return CATALOG;
  });
