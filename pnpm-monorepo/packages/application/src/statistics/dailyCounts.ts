import {
  addDaysToLocalDate,
  AuditEventType,
  getLocalDate,
  getStartOfLocalDay,
  ORGANIZATION_TIMEZONE,
  toDateColumnValue,
  toLocalDateKey,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";

/**
 * The midnight jobs count the day that just ended: the day before the run in
 * the time zone of the organization. The time zone of the process does not
 * change it.
 */
export interface CountedDay {
  /** The value of the column `day` of the statistics tables */
  readonly day: Date;
  /** `YYYY-MM-DD` */
  readonly key: string;
  /** The first moment of the day */
  readonly start: Date;
  /** The first moment after the day */
  readonly end: Date;
}

export const getCountedDay = (now: Date): CountedDay => {
  const today = getLocalDate(now, ORGANIZATION_TIMEZONE);
  const countedDate = addDaysToLocalDate(today, -1);

  return {
    day: toDateColumnValue(countedDate),
    key: toLocalDateKey(countedDate),
    start: getStartOfLocalDay(countedDate, ORGANIZATION_TIMEZONE),
    end: getStartOfLocalDay(today, ORGANIZATION_TIMEZONE),
  };
};

/** A Prisma model with one row for each key, for example each day */
interface CountTable<Row> {
  createMany(args: {
    data: Row[];
    skipDuplicates: true;
  }): PromiseLike<{ count: number }>;
}

export interface DailyCountOutput {
  /** The counted day, `YYYY-MM-DD` */
  readonly date: string;
  readonly count: number;
  /** False when an earlier run saved the count of this day already */
  readonly saved: boolean;
}

/**
 * Counts the day that just ended and saves the count. A repeated run keeps
 * the count of the first run and writes no audit event.
 */
export const countAndSaveDay = async (
  context: Pick<ApplicationContext, "audit" | "now">,
  {
    table,
    count,
    auditEventType,
  }: {
    readonly table: CountTable<{ day: Date; count: number }>;
    /** Counts what occurred from the start of the day until before its end */
    readonly count: (countedDay: CountedDay) => Promise<number>;
    readonly auditEventType:
      AuditEventType.UNIQUE_LOGINS_COUNTED | AuditEventType.MCP_USAGE_COUNTED;
  },
): Promise<DailyCountOutput> => {
  const countedDay = getCountedDay(context.now());
  const value = await count(countedDay);

  const created = await table.createMany({
    data: [{ day: countedDay.day, count: value }],
    skipDuplicates: true,
  });
  if (created.count <= 0)
    return { date: countedDay.key, count: value, saved: false };

  await context.audit.create([
    {
      type: auditEventType,
      data: { date: countedDay.start.toISOString(), count: value },
      createdById: null,
    },
  ]);

  return { date: countedDay.key, count: value, saved: true };
};

export interface CountsPerEntityOutput {
  readonly entityCount: number;
  /** Zero for a repeated run */
  readonly savedCount: number;
}

/**
 * Saves a count of the day that just ended for each entity, also 0: the
 * series of an entity then has a value on each day. A repeated run keeps the
 * counts of the first run.
 */
export const saveCountsPerEntity = async <Row>(
  context: Pick<ApplicationContext, "now">,
  {
    table,
    entityIds,
    counts,
    toRow,
  }: {
    readonly table: CountTable<Row>;
    readonly entityIds: readonly string[];
    /** An entity without a count gets 0 */
    readonly counts: ReadonlyMap<string, number>;
    readonly toRow: (entityId: string, day: Date, count: number) => Row;
  },
): Promise<CountsPerEntityOutput> => {
  const { day } = getCountedDay(context.now());

  const created = await table.createMany({
    data: entityIds.map((entityId) =>
      toRow(entityId, day, counts.get(entityId) ?? 0),
    ),
    skipDuplicates: true,
  });

  return { entityCount: entityIds.length, savedCount: created.count };
};
