import type { Prisma } from "@sam-monorepo/database/client";
import { getNotExpiredWhere } from "@sam-monorepo/domain";

/** The list of the active entries and the sum of the penalty points */
export const buildActivePenaltyEntryWhere = (
  now: Date,
): Prisma.PenaltyEntryWhereInput => ({
  deletedAt: null,
  ...getNotExpiredWhere(now),
});
