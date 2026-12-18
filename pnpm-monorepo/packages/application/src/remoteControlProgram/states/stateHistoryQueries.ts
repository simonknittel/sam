import { Prisma } from "@sam-monorepo/database/client";
import { CapabilityId, type StateCapabilityId } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import type { VisibleTimeFilter } from "../access/visibleTimeFilters.js";
import type { FeedEntryPosition } from "../feeds/feedEntryPosition.js";
import type { StateHistoryContext } from "./stateHistory.js";

/**
 * The SQL reads of the history tables that Prisma cannot express: the window
 * function of the changes and the distinct game environments. The values of
 * the input are parameters. The names of the tables and the columns come
 * from the generated Prisma client.
 */

/** The columns of a history row that are not a field of the value */
const NON_VALUE_COLUMNS = {
  id: true,
  capabilityVersion: true,
  ownerId: true,
  runtimeId: true,
  connectorId: true,
  connectorVersion: true,
  mappingVersion: true,
  gameEnvironment: true,
  gameBuild: true,
  observedAt: true,
  receivedAt: true,
} as const satisfies Record<
  keyof StateHistoryContext | "id" | "capabilityVersion",
  true
>;

interface HistoryTable {
  readonly name: Prisma.ModelName;
  /**
   * One column for each field of the value. A new field of a new capability
   * version is a new column (decision 42), thus it counts automatically.
   */
  readonly valueColumns: readonly string[];
}

const toHistoryTable = (
  name: Prisma.ModelName,
  scalarFields: Readonly<Record<string, string>>,
): HistoryTable => ({
  name,
  valueColumns: Object.values(scalarFields).filter(
    (column) => !Object.hasOwn(NON_VALUE_COLUMNS, column),
  ),
});

const HISTORY_TABLES: Readonly<Record<StateCapabilityId, HistoryTable>> = {
  [CapabilityId.PlayerStatus]: toHistoryTable(
    Prisma.ModelName.RemoteControlProgramPlayerStatusHistory,
    Prisma.RemoteControlProgramPlayerStatusHistoryScalarFieldEnum,
  ),
  [CapabilityId.WalletBalance]: toHistoryTable(
    Prisma.ModelName.RemoteControlProgramWalletBalanceHistory,
    Prisma.RemoteControlProgramWalletBalanceHistoryScalarFieldEnum,
  ),
  [CapabilityId.Location]: toHistoryTable(
    Prisma.ModelName.RemoteControlProgramLocationHistory,
    Prisma.RemoteControlProgramLocationHistoryScalarFieldEnum,
  ),
  [CapabilityId.GameSession]: toHistoryTable(
    Prisma.ModelName.RemoteControlProgramGameSessionHistory,
    Prisma.RemoteControlProgramGameSessionHistoryScalarFieldEnum,
  ),
};

const toIdentifier = (name: string) => `"${name}"`;

/**
 * The rows that the viewer can read: the owners and the times of the
 * filters (at least one), and the game environment of the input. Without a
 * game environment: all rows. Null: the rows without a game environment.
 */
const createVisibleRowsCondition = (
  filters: readonly VisibleTimeFilter[],
  gameEnvironment: string | null | undefined,
) => {
  const ownersAndTimes = Prisma.join(
    filters.map(({ ownerCitizenIds, time }) =>
      Prisma.join(
        [
          Prisma.sql`"ownerId" = ANY(${ownerCitizenIds}::text[])`,
          ...(time.gte
            ? [Prisma.sql`"observedAt" >= ${time.gte}::timestamptz`]
            : []),
          ...(time.lt
            ? [Prisma.sql`"observedAt" < ${time.lt}::timestamptz`]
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

  if (gameEnvironment === undefined) return ownersAndTimes;
  if (gameEnvironment === null)
    return Prisma.sql`${ownersAndTimes} AND "gameEnvironment" IS NULL`;
  return Prisma.sql`${ownersAndTimes} AND "gameEnvironment" = ${gameEnvironment}`;
};

export interface HistoryRowPosition {
  readonly id: string;
  readonly observedAt: Date;
}

export interface ChangedHistoryRowsInput {
  readonly capabilityId: StateCapabilityId;
  /** At least one filter */
  readonly filters: readonly VisibleTimeFilter[];
  readonly gameEnvironment: string | null | undefined;
  /** The rows after this position */
  readonly pageCursor: FeedEntryPosition | undefined;
  readonly limit: number;
}

/**
 * The positions of the visible rows whose value differs from the previous
 * visible row of the same owner and game environment, and of the first
 * visible row of each owner and game environment, in the order of the reads
 * of the history. The window function sees only the visible rows, thus a
 * row that the viewer cannot read never counts. The cursor applies after
 * the window function, thus a page boundary does not change the result. A
 * first row without a value (for example `player_status` without vitals and
 * without a vehicle)
 * has the same columns as the missing previous row, thus the id tells the
 * first row.
 */
export const findChangedHistoryRowPositions = (
  prisma: ApplicationContext["prisma"],
  {
    capabilityId,
    filters,
    gameEnvironment,
    pageCursor,
    limit,
  }: ChangedHistoryRowsInput,
) => {
  const { name, valueColumns } = HISTORY_TABLES[capabilityId];
  const values = valueColumns.map(toIdentifier);
  const previousValues = values.map(
    (value) => `LAG(${value}) OVER "ownerEnvironment"`,
  );

  return prisma.$queryRaw<HistoryRowPosition[]>`
    SELECT "id", "observedAt"
    FROM (
      SELECT
        "id",
        "observedAt",
        (
          LAG("id") OVER "ownerEnvironment" IS NULL
          OR ROW(${Prisma.raw(values.join(", "))})
            IS DISTINCT FROM ROW(${Prisma.raw(previousValues.join(", "))})
        ) AS "isChange"
      FROM ${Prisma.raw(toIdentifier(name))}
      WHERE ${createVisibleRowsCondition(filters, gameEnvironment)}
      WINDOW "ownerEnvironment" AS (
        PARTITION BY "ownerId", "gameEnvironment"
        ORDER BY "observedAt", "id"
      )
    ) AS "visibleRows"
    WHERE "isChange"
      ${pageCursor ? Prisma.sql`AND ("observedAt", "id") > (${pageCursor.time}::timestamptz, ${pageCursor.id})` : Prisma.empty}
    ORDER BY "observedAt", "id"
    LIMIT ${limit}
  `;
};

export interface HistoryGameEnvironmentsInput {
  readonly capabilityId: StateCapabilityId;
  /** At least one filter */
  readonly filters: readonly VisibleTimeFilter[];
  readonly limit: number;
}

/** The distinct game environments of the visible rows, null last */
export const findHistoryGameEnvironments = async (
  prisma: ApplicationContext["prisma"],
  { capabilityId, filters, limit }: HistoryGameEnvironmentsInput,
) => {
  const rows = await prisma.$queryRaw<
    { readonly gameEnvironment: string | null }[]
  >`
    SELECT DISTINCT "gameEnvironment"
    FROM ${Prisma.raw(toIdentifier(HISTORY_TABLES[capabilityId].name))}
    WHERE ${createVisibleRowsCondition(filters, undefined)}
    ORDER BY "gameEnvironment" NULLS LAST
    LIMIT ${limit}
  `;

  return rows.map((row) => row.gameEnvironment);
};
