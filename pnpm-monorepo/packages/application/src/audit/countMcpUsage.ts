import { AuditEventType } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import {
  countAndSaveDay,
  type DailyCountOutput,
} from "../statistics/dailyCounts.js";
import { withSpan } from "../withSpan.js";

export const countMcpUsage = (
  context: ApplicationContext,
): Promise<DailyCountOutput> =>
  withSpan(context, "countMcpUsage", () =>
    countAndSaveDay(context, {
      table: context.prisma.dailyMcpUsageCount,
      count: ({ start, end }) =>
        context.prisma.auditEvent.count({
          where: { triggeredViaMcp: true, createdAt: { gte: start, lt: end } },
        }),
      auditEventType: AuditEventType.MCP_USAGE_COUNTED,
    }),
  );
