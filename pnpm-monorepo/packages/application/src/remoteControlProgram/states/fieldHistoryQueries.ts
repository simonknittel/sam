import { Prisma } from "@sam-monorepo/database/client";
import type {
  ObservedTimeRange,
  StateCapabilityId,
  StateFieldHistoryRow,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import type { VisibleTime } from "../access/visibleTimeFilters.js";

/**
 * The SQL reads of the history of the fields and of its periods. The values
 * of the input are parameters.
 */

type DatabaseClient = ApplicationContext["prisma"];

/** One field of one owner, in the times that the viewer can read */
export interface VisibleFieldHistory {
  readonly ownerCitizenId: string;
  readonly capabilityId: StateCapabilityId;
  readonly fieldPath: string;
  /** Null: without a game environment. Undefined: all game environments. */
  readonly gameEnvironment: string | null | undefined;
  /** At least one time */
  readonly times: readonly VisibleTime[];
}

interface FieldHistoryRow {
  readonly observedAt: Date;
  readonly isPeriodStart: boolean;
  readonly numberValue: number | null;
  readonly textValue: string | null;
  readonly booleanValue: boolean | null;
}

const toHistoryRow = ({
  observedAt,
  isPeriodStart,
  numberValue,
  textValue,
  booleanValue,
}: FieldHistoryRow): StateFieldHistoryRow => ({
  observedAt,
  isPeriodStart,
  value: numberValue ?? textValue ?? booleanValue,
});

const createFieldCondition = ({
  ownerCitizenId,
  capabilityId,
  fieldPath,
}: Omit<VisibleFieldHistory, "gameEnvironment">) =>
  Prisma.sql`history."ownerId" = ${ownerCitizenId}
    AND history."capabilityId" = ${capabilityId}
    AND history."fieldPath" = ${fieldPath}`;

/** The condition for the rows of the history in the times */
const createTimesCondition = (times: readonly VisibleTime[]) =>
  Prisma.join(
    times.map(({ gte, lt }) =>
      Prisma.join(
        [
          Prisma.sql`TRUE`,
          ...(gte
            ? [Prisma.sql`history."observedAt" >= ${gte}::timestamptz`]
            : []),
          ...(lt
            ? [Prisma.sql`history."observedAt" < ${lt}::timestamptz`]
            : []),
        ],
        " AND ",
        "(",
        ")",
      ),
    ),
    " OR ",
    "(",
    ")",
  );

const createEnvironmentCondition = (
  gameEnvironment: VisibleFieldHistory["gameEnvironment"],
) => {
  if (gameEnvironment === undefined) return Prisma.sql`TRUE`;
  if (gameEnvironment === null)
    return Prisma.sql`period."gameEnvironment" IS NULL`;
  return Prisma.sql`period."gameEnvironment" = ${gameEnvironment}`;
};

const ROW_COLUMNS = Prisma.sql`
  history."id",
  history."observedAt",
  history."isPeriodStart",
  history."numberValue",
  history."textValue",
  history."booleanValue"
`;

const createVisibleRowsQuery = (history: VisibleFieldHistory) => Prisma.sql`
  SELECT ${ROW_COLUMNS}
  FROM "RemoteControlProgramFieldHistory" AS history
  JOIN "RemoteControlProgramObservationPeriod" AS period
    ON period."id" = history."periodId"
  WHERE ${createFieldCondition(history)}
    AND ${createTimesCondition(history.times)}
    AND ${createEnvironmentCondition(history.gameEnvironment)}
`;

export enum FieldHistoryOrder {
  OldestFirst = "oldest_first",
  NewestFirst = "newest_first",
}

/** The rows in the times, in the order of the input */
export const findFieldHistoryRows = async (
  prisma: DatabaseClient,
  history: VisibleFieldHistory,
  order: FieldHistoryOrder,
  limit: number,
) => {
  // The id breaks the tie of two rows of the same moment
  const orderBy =
    order === FieldHistoryOrder.OldestFirst
      ? Prisma.sql`"observedAt", "id"`
      : Prisma.sql`"observedAt" DESC, "id" DESC`;
  const rows = await prisma.$queryRaw<FieldHistoryRow[]>`
    ${createVisibleRowsQuery(history)}
    ORDER BY ${orderBy}
    LIMIT ${limit}
  `;

  return rows.map(toHistoryRow);
};

/**
 * The rows that a graph needs: the first, the last, the lowest and the
 * highest row of each part of the range, the rows without a value, and the
 * rows before and after them. Thus the graph keeps each peak and each low, and
 * a time without a value keeps its value before and after. It only selects
 * rows, and changes no value. The oldest row first.
 */
export const findFieldHistoryGraphRows = async (
  prisma: DatabaseClient,
  history: VisibleFieldHistory,
  range: { readonly start: Date; readonly end: Date },
  { partCount, limit }: { readonly partCount: number; readonly limit: number },
) => {
  const partSeconds =
    (range.end.getTime() - range.start.getTime()) / 1_000 / partCount;
  const rows = await prisma.$queryRaw<FieldHistoryRow[]>`
    WITH visible AS (${createVisibleRowsQuery(history)}),
    parts AS (
      SELECT
        *,
        floor(
          extract(epoch FROM "observedAt" - ${range.start}::timestamptz)
          / ${partSeconds}::double precision
        ) AS part
      FROM visible
    ),
    ranked AS (
      SELECT
        *,
        row_number() OVER (PARTITION BY part ORDER BY "observedAt", "id") AS first_rank,
        row_number() OVER (PARTITION BY part ORDER BY "observedAt" DESC, "id" DESC) AS last_rank,
        row_number() OVER (PARTITION BY part ORDER BY "numberValue" NULLS LAST, "id") AS lowest_rank,
        row_number() OVER (PARTITION BY part ORDER BY "numberValue" DESC NULLS LAST, "id") AS highest_rank,
        lag("numberValue") OVER (ORDER BY "observedAt", "id") AS previous_value,
        lead("numberValue") OVER (ORDER BY "observedAt", "id") AS next_value
      FROM parts
    )
    SELECT "observedAt", "isPeriodStart", "numberValue", "textValue", "booleanValue"
    FROM ranked
    WHERE 1 IN (first_rank, last_rank, lowest_rank, highest_rank)
      OR "isPeriodStart"
      OR "numberValue" IS NULL
      OR previous_value IS NULL
      OR next_value IS NULL
    ORDER BY "observedAt", "id"
    LIMIT ${limit}
  `;

  return rows.map(toHistoryRow);
};

/**
 * The values at the starts of the times: the last row before the start, when
 * its period covers the start. The time of the row is the start, thus the
 * viewer does not see when the value before the start changed.
 */
export const findFieldValuesAtStarts = async (
  prisma: DatabaseClient,
  history: VisibleFieldHistory,
): Promise<StateFieldHistoryRow[]> => {
  const rowsByTime = await Promise.all(
    history.times.map(async ({ gte: start }) => {
      if (!start) return [];

      const rows = await prisma.$queryRaw<FieldHistoryRow[]>`
        SELECT last_row.*
        FROM "RemoteControlProgramObservationPeriod" AS period
        CROSS JOIN LATERAL (
          SELECT ${ROW_COLUMNS}
          FROM "RemoteControlProgramFieldHistory" AS history
          WHERE ${createFieldCondition(history)}
            AND history."periodId" = period."id"
            AND history."observedAt" >= period."startedAt"
            AND history."observedAt" < ${start}::timestamptz
          ORDER BY history."observedAt" DESC, history."id" DESC
          LIMIT 1
        ) AS last_row
        WHERE period."ownerId" = ${history.ownerCitizenId}
          AND period."startedAt" < ${start}::timestamptz
          AND period."endedAt" >= ${start}::timestamptz
          AND ${createEnvironmentCondition(history.gameEnvironment)}
        ORDER BY last_row."observedAt", last_row."id"
      `;
      return rows
        .map(toHistoryRow)
        .filter(({ value }) => value !== null)
        .map(({ value }) => ({
          observedAt: start,
          value,
          isPeriodStart: true,
        }));
    }),
  );

  return rowsByTime.flat();
};

/** The parts of the newest periods in the times, in the order of their starts */
export const findObservedTimeRanges = async (
  prisma: DatabaseClient,
  { ownerCitizenId, times, gameEnvironment }: VisibleFieldHistory,
  limit: number,
): Promise<ObservedTimeRange[]> => {
  const periods = await prisma.remoteControlProgramObservationPeriod.findMany({
    where: {
      ownerId: ownerCitizenId,
      gameEnvironment,
      OR: times.map(({ gte, lt }) => ({
        startedAt: { lt },
        endedAt: { gte },
      })),
    },
    orderBy: { startedAt: "desc" },
    take: limit,
    select: { startedAt: true, endedAt: true },
  });

  return periods
    .flatMap(({ startedAt, endedAt }) =>
      times.flatMap(({ gte, lt }) => {
        const start = gte && gte > startedAt ? gte : startedAt;
        const end = lt && lt < endedAt ? lt : endedAt;
        return start <= end ? [{ startedAt: start, endedAt: end }] : [];
      }),
    )
    .toSorted(
      (first, second) => first.startedAt.getTime() - second.startedAt.getTime(),
    );
};

/**
 * The game environments with a value of the field in the times, null last. A
 * period can start before a time: the value continues into the time, or the
 * time has rows of its own.
 */
export const findFieldGameEnvironments = async (
  prisma: DatabaseClient,
  history: Omit<VisibleFieldHistory, "gameEnvironment">,
  limit: number,
) => {
  const periodRows = Prisma.sql`
    FROM "RemoteControlProgramFieldHistory" AS history
    WHERE ${createFieldCondition(history)}
      AND history."periodId" = period."id"
      AND history."observedAt" >= period."startedAt"
      AND history."observedAt" <= period."endedAt"
  `;
  const continuesInto = history.times.flatMap(({ gte: start }) =>
    start
      ? [
          Prisma.sql`(
            period."startedAt" < ${start}::timestamptz
            AND period."endedAt" >= ${start}::timestamptz
            AND (
              SELECT num_nonnulls(history."numberValue", history."textValue", history."booleanValue")
              ${periodRows}
                AND history."observedAt" < ${start}::timestamptz
              ORDER BY history."observedAt" DESC, history."id" DESC
              LIMIT 1
            ) > 0
          )`,
        ]
      : [],
  );
  const rows = await prisma.$queryRaw<
    { readonly gameEnvironment: string | null }[]
  >`
    SELECT DISTINCT period."gameEnvironment"
    FROM "RemoteControlProgramObservationPeriod" AS period
    WHERE period."ownerId" = ${history.ownerCitizenId}
      AND ${Prisma.join(
        [
          Prisma.sql`EXISTS (SELECT 1 ${periodRows} AND ${createTimesCondition(history.times)})`,
          ...continuesInto,
        ],
        " OR ",
        "(",
        ")",
      )}
    ORDER BY period."gameEnvironment" NULLS LAST
    LIMIT ${limit}
  `;

  return rows.map(({ gameEnvironment }) => gameEnvironment);
};
