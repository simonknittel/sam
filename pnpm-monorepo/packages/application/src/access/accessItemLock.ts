import type { Prisma } from "@sam-monorepo/database/client";
import { AccessItemKind } from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  buildAccessGrantItemWhere,
  getAccessOwnerId,
  toAccessGrants,
} from "./accessGrantRows.js";
import type { AccessTargetItem, CurrentAccess } from "./accessTarget.js";

const lockItemRow = (
  transaction: Prisma.TransactionClient,
  { kind, id }: AccessTargetItem,
): Promise<unknown[]> => {
  switch (kind) {
    case AccessItemKind.EventTemplate:
      return transaction.$queryRaw<
        unknown[]
      >`SELECT 1 FROM "EventTemplate" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE`;

    case AccessItemKind.Event:
      return transaction.$queryRaw<
        unknown[]
      >`SELECT 1 FROM "Event" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE`;

    case AccessItemKind.Task:
      return transaction.$queryRaw<
        unknown[]
      >`SELECT 1 FROM "Task" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE`;

    case AccessItemKind.GameMfdDashboard:
      return transaction.$queryRaw<
        unknown[]
      >`SELECT 1 FROM "GameMfdDashboard" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE`;

    case AccessItemKind.ExternalApp:
      return transaction.$queryRaw<
        unknown[]
      >`SELECT 1 FROM "ExternalApp" WHERE "id" = ${id} FOR UPDATE`;

    default:
      throw new Error(`Unknown access item kind: ${kind satisfies never}`);
  }
};

/**
 * Locks the row of the item until the end of the transaction and reads its
 * owner and grants again. Each write of the grants or of the owner locks the
 * row first, thus a parallel write waits, and the transaction builds the new
 * grants from data that stays current until the commit (no lost update).
 *
 * @returns Null when the item does not exist or is deleted
 */
export const lockAccessItem = async (
  transaction: Prisma.TransactionClient,
  item: AccessTargetItem,
): Promise<CurrentAccess | null> => {
  const rows = await lockItemRow(transaction, item);
  if (rows.length === 0) return null;

  const grantRows = await transaction.accessGrant.findMany({
    where: buildAccessGrantItemWhere(item),
    select: ACCESS_GRANT_SELECT,
  });

  return {
    ownerId: getAccessOwnerId(grantRows),
    grants: toAccessGrants(grantRows),
  };
};
