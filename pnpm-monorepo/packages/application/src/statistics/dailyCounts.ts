import {
  addDaysToLocalDate,
  getLocalDate,
  getStartOfLocalDay,
  ORGANIZATION_TIMEZONE,
  toDateColumnValue,
  toLocalDateKey,
  type AuditEventType,
  type LocalDate,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";

/**
 * The midnight jobs count the day that just ended: the day before the run in
 * the time zone of the organization. The time zone of the process does not
 * change it.
 */
export interface CountedDay {
  readonly date: LocalDate;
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
  const date = addDaysToLocalDate(today, -1);

  return {
    date,
    day: toDateColumnValue(date),
    key: toLocalDateKey(date),
    start: getStartOfLocalDay(date, ORGANIZATION_TIMEZONE),
    end: getStartOfLocalDay(today, ORGANIZATION_TIMEZONE),
  };
};

/** A Prisma model with one row for each day */
interface CountTable {
  createMany(args: {
    data: { day: Date; count: number }[];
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
    readonly table: CountTable;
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
  const saved = created.count > 0;
  if (saved)
    await context.audit.create([
      {
        type: auditEventType,
        data: { date: countedDay.start.toISOString(), count: value },
        createdById: null,
      },
    ]);

  return { date: countedDay.key, count: value, saved };
};
