import type { Prisma } from "@sam-monorepo/database/client";

/**
 * The rule of the items with an optional expiry (tasks and penalty entries):
 * an item still counts at the time of its expiry, and an item without an
 * expiry never expires
 */
export const isExpired = (expiresAt: Date | null, now: Date): boolean =>
  expiresAt !== null && expiresAt < now;

/** The where fragment of the items that `isExpired()` does not match */
export const getNotExpiredWhere = (now: Date) =>
  ({
    OR: [{ expiresAt: { gte: now } }, { expiresAt: null }],
  }) satisfies Prisma.TaskWhereInput & Prisma.PenaltyEntryWhereInput;

/** The where fragment of the items that `isExpired()` matches */
export const getExpiredWhere = (now: Date) =>
  ({
    expiresAt: { lt: now },
  }) satisfies Prisma.TaskWhereInput & Prisma.PenaltyEntryWhereInput;
