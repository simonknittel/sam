import {
  addDaysToLocalDate,
  getLocalDate,
  ORGANIZATION_TIMEZONE,
  toLocalDateKey,
  type LocalDate,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";

/**
 * The statistics of the dashboard of the app Statistiken. The views of the
 * schema `statistics` hold their values. The MCP tools and their tests read
 * this one list.
 */

/** The views have no earlier day */
export const FIRST_STATISTICS_DATE: LocalDate = {
  year: 2025,
  month: 12,
  day: 2,
};

export const FIRST_STATISTICS_DAY = toLocalDateKey(FIRST_STATISTICS_DATE);

/** The views give only complete days */
export const getLastStatisticsDate = (
  context: Pick<ApplicationContext, "now">,
): LocalDate =>
  addDaysToLocalDate(getLocalDate(context.now(), ORGANIZATION_TIMEZONE), -1);

/** The order of the members is the order of the charts of the dashboard */
export enum StatisticKey {
  FleetTotal = "fleet_total",
  ShipsPerVariant = "ships_per_variant",
  FleetValueUsd = "fleet_value_usd",
  FleetValueAuec = "fleet_value_auec",
  Logins = "logins",
  Citizens = "citizens",
  Organizations = "organizations",
  RegisteredUsers = "registered_users",
  CitizensPerRole = "citizens_per_role",
  Events = "events",
  NewSilc = "new_silc",
  McpUsage = "mcp_usage",
}

export enum StatisticUnit {
  Count = "count",
  /** Like the values of the fleet tools */
  UsdCents = "usd_cents",
  Auec = "auec",
  Silc = "silc",
}

export enum StatisticValueKind {
  /** The state at the end of the day, for example the number of citizens */
  TotalAtEndOfDay = "total_at_end_of_day",
  /** What occurred on the day, for example the logins of the day */
  AmountOfDay = "amount_of_day",
}

export enum StatisticIdsFilter {
  ShipVariants = "ship_variants",
  Roles = "roles",
}

/** The views of the schema `statistics` with the values of the statistics */
export enum StatisticView {
  DailyShipCounts = "daily_ship_counts",
  DailyFleetValues = "daily_fleet_values",
  DailyLoginCounts = "daily_login_counts",
  DailyCitizenTotals = "daily_citizen_totals",
  DailyOrganizationTotals = "daily_organization_totals",
  DailyUserTotals = "daily_user_totals",
  DailyRoleCitizenCounts = "daily_role_citizen_counts",
  DailyEventCounts = "daily_event_counts",
  DailyNewSilc = "daily_new_silc",
  DailyMcpUsageCounts = "daily_mcp_usage_counts",
}

/** The rows of the view of a statistic. Each view has the column `day`. */
export enum StatisticSourceKind {
  /** One row for each day */
  DayValue = "day_value",
  /** One row for each item and day: the statistic is the sum of the items */
  SumOfItems = "sum_of_items",
  /** One row for each item and day: one series for each item */
  ItemSeries = "item_series",
  /**
   * One row for each day with a value for each acquisition source of the
   * ships: the total and one series for each source
   */
  AcquisitionSources = "acquisition_sources",
}

interface SingleSeriesSource {
  readonly kind: StatisticSourceKind.DayValue | StatisticSourceKind.SumOfItems;
  readonly view: StatisticView;
  readonly valueColumn: string;
}

export interface ItemSeriesSource {
  readonly kind: StatisticSourceKind.ItemSeries;
  readonly view: StatisticView;
  readonly idsFilter: StatisticIdsFilter;
  readonly idColumn: string;
  readonly nameColumn: string;
  readonly valueColumn: string;
}

export interface AcquisitionSourcesSource {
  readonly kind: StatisticSourceKind.AcquisitionSources;
  readonly view: StatisticView;
  readonly storeColumn: string;
  readonly inGameColumn: string;
  readonly unknownColumn: string;
}

type StatisticSource =
  SingleSeriesSource | ItemSeriesSource | AcquisitionSourcesSource;

export interface StatisticDefinition {
  readonly key: StatisticKey;
  /** German: the title of the chart in the app */
  readonly title: string;
  /** English: for the model of an MCP client */
  readonly description: string;
  readonly unit: StatisticUnit;
  readonly valueKind: StatisticValueKind;
  /**
   * False: one series with the key as its id and the title as its name. The
   * fleet values have four fixed series, the others one series for each item.
   */
  readonly hasMultipleSeries: boolean;
  readonly idsFilter: StatisticIdsFilter | null;
  /**
   * The view and its columns. The reader puts the names into its SQL, thus
   * they must be fixed names.
   */
  readonly source: StatisticSource;
}

const ACQUISITION_SOURCE_SERIES_DESCRIPTION =
  "Series: total, and one series for each acquisition source of the ships (store, in_game, and unknown for the ships without a source).";

const STATISTIC_DEFINITIONS: Readonly<
  Record<
    StatisticKey,
    Omit<StatisticDefinition, "key" | "hasMultipleSeries" | "idsFilter">
  >
> = {
  [StatisticKey.FleetTotal]: {
    title: "Flotte gesamt",
    description:
      "The number of ships that the members of the organization own.",
    unit: StatisticUnit.Count,
    valueKind: StatisticValueKind.TotalAtEndOfDay,
    source: {
      kind: StatisticSourceKind.SumOfItems,
      view: StatisticView.DailyShipCounts,
      valueColumn: "ship_count",
    },
  },
  [StatisticKey.ShipsPerVariant]: {
    title: "Flotte",
    description:
      "The number of ships that the members of the organization own, one series for each ship variant.",
    unit: StatisticUnit.Count,
    valueKind: StatisticValueKind.TotalAtEndOfDay,
    source: {
      kind: StatisticSourceKind.ItemSeries,
      view: StatisticView.DailyShipCounts,
      idsFilter: StatisticIdsFilter.ShipVariants,
      idColumn: "variant_id",
      nameColumn: "variant_name",
      valueColumn: "ship_count",
    },
  },
  [StatisticKey.FleetValueUsd]: {
    title: "Flottenwert (USD)",
    description: `The value of the ships of the members of the organization: the sum of the store prices of their variants, in USD cents. ${ACQUISITION_SOURCE_SERIES_DESCRIPTION}`,
    unit: StatisticUnit.UsdCents,
    valueKind: StatisticValueKind.TotalAtEndOfDay,
    source: {
      kind: StatisticSourceKind.AcquisitionSources,
      view: StatisticView.DailyFleetValues,
      storeColumn: "store_value_usd_cents",
      inGameColumn: "in_game_value_usd_cents",
      unknownColumn: "unknown_value_usd_cents",
    },
  },
  [StatisticKey.FleetValueAuec]: {
    title: "Flottenwert (aUEC)",
    description: `The value of the ships of the members of the organization: the sum of the in-game prices of their variants, in aUEC. ${ACQUISITION_SOURCE_SERIES_DESCRIPTION}`,
    unit: StatisticUnit.Auec,
    valueKind: StatisticValueKind.TotalAtEndOfDay,
    source: {
      kind: StatisticSourceKind.AcquisitionSources,
      view: StatisticView.DailyFleetValues,
      storeColumn: "store_value_auec",
      inGameColumn: "in_game_value_auec",
      unknownColumn: "unknown_value_auec",
    },
  },
  [StatisticKey.Logins]: {
    title: "Logins",
    description: "The number of users who used the web app on the day.",
    unit: StatisticUnit.Count,
    valueKind: StatisticValueKind.AmountOfDay,
    source: {
      kind: StatisticSourceKind.DayValue,
      view: StatisticView.DailyLoginCounts,
      valueColumn: "login_count",
    },
  },
  [StatisticKey.Citizens]: {
    title: "Citizens",
    description:
      "The number of citizens in SAM (members and other players) that are not deleted.",
    unit: StatisticUnit.Count,
    valueKind: StatisticValueKind.TotalAtEndOfDay,
    source: {
      kind: StatisticSourceKind.DayValue,
      view: StatisticView.DailyCitizenTotals,
      valueColumn: "citizen_total",
    },
  },
  [StatisticKey.Organizations]: {
    title: "Organisationen",
    description: "The number of organizations in SAM.",
    unit: StatisticUnit.Count,
    valueKind: StatisticValueKind.TotalAtEndOfDay,
    source: {
      kind: StatisticSourceKind.DayValue,
      view: StatisticView.DailyOrganizationTotals,
      valueColumn: "organization_total",
    },
  },
  [StatisticKey.RegisteredUsers]: {
    title: "Registrierte Benutzer",
    description: "The number of user accounts of SAM.",
    unit: StatisticUnit.Count,
    valueKind: StatisticValueKind.TotalAtEndOfDay,
    source: {
      kind: StatisticSourceKind.DayValue,
      view: StatisticView.DailyUserTotals,
      valueColumn: "user_total",
    },
  },
  [StatisticKey.CitizensPerRole]: {
    title: "Rollen",
    description:
      "The number of active citizens with the role, one series for each role that the user can see.",
    unit: StatisticUnit.Count,
    valueKind: StatisticValueKind.TotalAtEndOfDay,
    source: {
      kind: StatisticSourceKind.ItemSeries,
      view: StatisticView.DailyRoleCitizenCounts,
      idsFilter: StatisticIdsFilter.Roles,
      idColumn: "role_id",
      nameColumn: "role_name",
      valueColumn: "citizen_count",
    },
  },
  [StatisticKey.Events]: {
    title: "Events",
    description:
      "The number of events that start on the day. Deleted events do not count.",
    unit: StatisticUnit.Count,
    valueKind: StatisticValueKind.AmountOfDay,
    source: {
      kind: StatisticSourceKind.DayValue,
      view: StatisticView.DailyEventCounts,
      valueColumn: "event_count",
    },
  },
  [StatisticKey.NewSilc]: {
    title: "SILC",
    description:
      "The new SILC of the day: the sum of the positive SILC transactions that are not deleted, without the transactions that book a negative balance to 0 (at the end of a SINcome collection phase and when all SILC expire).",
    unit: StatisticUnit.Silc,
    valueKind: StatisticValueKind.AmountOfDay,
    source: {
      kind: StatisticSourceKind.DayValue,
      view: StatisticView.DailyNewSilc,
      valueColumn: "new_silc",
    },
  },
  [StatisticKey.McpUsage]: {
    title: "MCP-Nutzung",
    description:
      "The number of system log entries of the day that an MCP client caused (not the number of tool calls).",
    unit: StatisticUnit.Count,
    valueKind: StatisticValueKind.AmountOfDay,
    source: {
      kind: StatisticSourceKind.DayValue,
      view: StatisticView.DailyMcpUsageCounts,
      valueColumn: "audit_event_count",
    },
  },
};

const hasMultipleSeries = (source: StatisticSource): boolean => {
  switch (source.kind) {
    case StatisticSourceKind.DayValue:
    case StatisticSourceKind.SumOfItems:
      return false;

    case StatisticSourceKind.ItemSeries:
    case StatisticSourceKind.AcquisitionSources:
      return true;

    default:
      throw new Error(`Unknown statistic source: ${source satisfies never}`);
  }
};

export const getStatisticDefinition = (
  key: StatisticKey,
): StatisticDefinition => {
  const definition = STATISTIC_DEFINITIONS[key];
  const { source } = definition;

  return {
    key,
    ...definition,
    hasMultipleSeries: hasMultipleSeries(source),
    idsFilter:
      source.kind === StatisticSourceKind.ItemSeries ? source.idsFilter : null,
  };
};

export const STATISTIC_CATALOG: readonly StatisticDefinition[] = Object.values(
  StatisticKey,
).map(getStatisticDefinition);
