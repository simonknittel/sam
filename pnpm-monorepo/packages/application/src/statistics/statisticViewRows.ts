import { Prisma } from "@sam-monorepo/database/client";
import * as z from "zod";
import type { ApplicationContext } from "../context.js";
import {
  getStatisticDefinition,
  StatisticSourceKind,
  type AcquisitionSourcesSource,
  type ItemSeriesSource,
  type StatisticKey,
  type StatisticView,
} from "./statisticCatalog.js";

export interface StatisticValueRow {
  /** `YYYY-MM-DD` */
  readonly day: string;
  readonly seriesId: string;
  readonly seriesName: string;
  readonly value: number;
}

interface StatisticRowQuery {
  readonly key: StatisticKey;
  /** The first day, `YYYY-MM-DD` */
  readonly from: string;
  /** The last day, `YYYY-MM-DD` */
  readonly to: string;
  /**
   * Only the ship variants or the roles with these ids. Without ids, only the
   * ship variants or the roles with a value above 0 on a day of the range,
   * because the midnight jobs write a 0 for each of them.
   */
  readonly ids: readonly string[] | undefined;
}

/**
 * A column of type `integer` comes back as a number, a column of type
 * `bigint` (the fleet values, the SILC sums, a `sum()`) as a bigint. The
 * values of the statistics stay far below `Number.MAX_SAFE_INTEGER`, which
 * `z.int()` checks.
 */
const integerSchema = z
  .union([z.int(), z.bigint()])
  .transform(Number)
  .pipe(z.int());

const singleSeriesRowsSchema = z.array(
  z.object({ day: z.iso.date(), value: integerSchema }),
);

const multipleSeriesRowsSchema = z.array(
  z.object({
    day: z.iso.date(),
    seriesId: z.string(),
    seriesName: z.string(),
    value: integerSchema,
  }),
);

const acquisitionSourceRowsSchema = z.array(
  z.object({
    day: z.iso.date(),
    store: integerSchema,
    inGame: integerSchema,
    unknown: integerSchema,
  }),
);

enum AcquisitionSourceSeries {
  Total = "total",
  Store = "store",
  InGame = "in_game",
  Unknown = "unknown",
}

/** The series names of the fleet value panels, without the currency */
const ACQUISITION_SOURCE_SERIES_NAMES: Readonly<
  Record<AcquisitionSourceSeries, string>
> = {
  [AcquisitionSourceSeries.Total]: "Gesamt",
  [AcquisitionSourceSeries.Store]: "Store",
  [AcquisitionSourceSeries.InGame]: "In-game",
  [AcquisitionSourceSeries.Unknown]: "Nicht angegeben",
};

/** A name of a statistic definition, never a value of the input */
const quoteName = (name: string) => Prisma.raw(`"${name}"`);

const viewName = (view: StatisticView) =>
  Prisma.sql`statistics.${quoteName(view)}`;

const dayFilter = ({ from, to }: StatisticRowQuery) =>
  Prisma.sql`"day" BETWEEN ${from}::date AND ${to}::date`;

/** @param source A query with the columns `day` and `value` */
const readSingleSeries = async (
  context: Pick<ApplicationContext, "prisma">,
  query: StatisticRowQuery,
  source: Prisma.Sql,
): Promise<StatisticValueRow[]> => {
  const rows = singleSeriesRowsSchema.parse(
    await context.prisma.$queryRaw<unknown[]>`
      SELECT "day"::text AS "day", "value"
      FROM (${source}) AS "source"
      WHERE ${dayFilter(query)}
    `,
  );
  const { key, title } = getStatisticDefinition(query.key);

  return rows.map((row) => ({
    day: row.day,
    seriesId: key,
    seriesName: title,
    value: row.value,
  }));
};

const readAcquisitionSourceSeries = async (
  context: Pick<ApplicationContext, "prisma">,
  query: StatisticRowQuery,
  source: AcquisitionSourcesSource,
): Promise<StatisticValueRow[]> => {
  const rows = acquisitionSourceRowsSchema.parse(
    await context.prisma.$queryRaw<unknown[]>`
      SELECT
        "day"::text AS "day",
        ${quoteName(source.storeColumn)} AS "store",
        ${quoteName(source.inGameColumn)} AS "inGame",
        ${quoteName(source.unknownColumn)} AS "unknown"
      FROM ${viewName(source.view)}
      WHERE ${dayFilter(query)}
    `,
  );

  return rows.flatMap(({ day, store, inGame, unknown }) =>
    (
      [
        [AcquisitionSourceSeries.Total, store + inGame + unknown],
        [AcquisitionSourceSeries.Store, store],
        [AcquisitionSourceSeries.InGame, inGame],
        [AcquisitionSourceSeries.Unknown, unknown],
      ] as const
    ).map(([seriesId, value]) => ({
      day,
      seriesId,
      seriesName: ACQUISITION_SOURCE_SERIES_NAMES[seriesId],
      value,
    })),
  );
};

/** All items: the caller removes the roles that the actor cannot see */
const readItemSeries = async (
  context: Pick<ApplicationContext, "prisma">,
  query: StatisticRowQuery,
  source: ItemSeriesSource,
): Promise<StatisticValueRow[]> => {
  const view = viewName(source.view);
  const idColumn = quoteName(source.idColumn);
  const valueColumn = quoteName(source.valueColumn);
  const seriesFilter = query.ids
    ? Prisma.sql`${idColumn} = ANY(${query.ids}::text[])`
    : Prisma.sql`${idColumn} IN (
        SELECT ${idColumn} FROM ${view}
        WHERE ${dayFilter(query)} AND ${valueColumn} > 0
      )`;

  return multipleSeriesRowsSchema.parse(
    await context.prisma.$queryRaw<unknown[]>`
      SELECT
        "day"::text AS "day",
        ${idColumn} AS "seriesId",
        ${quoteName(source.nameColumn)} AS "seriesName",
        ${valueColumn} AS "value"
      FROM ${view}
      WHERE ${dayFilter(query)} AND ${seriesFilter}
    `,
  );
};

/**
 * In no order. The view names, the column names and the filters are fixed SQL
 * of the statistic definitions; the days and the ids are bound parameters.
 */
export const readStatisticRows = (
  context: Pick<ApplicationContext, "prisma">,
  query: StatisticRowQuery,
): Promise<StatisticValueRow[]> => {
  const { source } = getStatisticDefinition(query.key);

  switch (source.kind) {
    case StatisticSourceKind.DayValue:
      return readSingleSeries(
        context,
        query,
        Prisma.sql`
          SELECT "day", ${quoteName(source.valueColumn)} AS "value"
          FROM ${viewName(source.view)}
        `,
      );

    case StatisticSourceKind.SumOfItems:
      return readSingleSeries(
        context,
        query,
        Prisma.sql`
          SELECT "day", sum(${quoteName(source.valueColumn)}) AS "value"
          FROM ${viewName(source.view)}
          GROUP BY "day"
        `,
      );

    case StatisticSourceKind.ItemSeries:
      return readItemSeries(context, query, source);

    case StatisticSourceKind.AcquisitionSources:
      return readAcquisitionSourceSeries(context, query, source);

    default:
      throw new Error(`Unknown statistic source: ${source satisfies never}`);
  }
};
