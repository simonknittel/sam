import { AuditEventType } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import {
  countAndSaveDay,
  type DailyCountOutput,
} from "../statistics/dailyCounts.js";
import { withSpan } from "../withSpan.js";

/**
 * A user who visits again after midnight gets a new `lastSeenAt` and is then
 * not in the counted day anymore, thus the count of the first run is the most
 * correct
 */
export const countUniqueLogins = (
  context: ApplicationContext,
): Promise<DailyCountOutput> =>
  withSpan(context, "countUniqueLogins", () =>
    countAndSaveDay(context, {
      table: context.prisma.dailyLoginCount,
      count: ({ start, end }) =>
        context.prisma.user.count({
          where: { lastSeenAt: { gte: start, lt: end } },
        }),
      auditEventType: AuditEventType.UNIQUE_LOGINS_COUNTED,
    }),
  );
