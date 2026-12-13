import type { Prisma } from "@sam-monorepo/database/client";
import { AccessItemKind } from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  buildAccessGrantItemWhere,
  toAccessGrants,
} from "./accessGrantRows.js";
import type { AccessTargetItem, CurrentAccess } from "./accessTarget.js";

interface OwnerRow {
  readonly ownerId: string | null;
}

const selectOwnerForUpdate = (
  transaction: Prisma.TransactionClient,
  { kind, id }: AccessTargetItem,
): Promise<OwnerRow[]> => {
  switch (kind) {
    case AccessItemKind.EventTemplate:
      return transaction.$queryRaw<
        OwnerRow[]
      >`SELECT "ownerId" FROM "EventTemplate" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE`;

    case AccessItemKind.Event:
      return transaction.$queryRaw<
        OwnerRow[]
      >`SELECT "ownerId" FROM "Event" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE`;

    case AccessItemKind.Task:
      return transaction.$queryRaw<
        OwnerRow[]
      >`SELECT "ownerId" FROM "Task" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE`;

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
  const [row] = await selectOwnerForUpdate(transaction, item);
  if (!row) return null;

  const grantRows = await transaction.accessGrant.findMany({
    where: buildAccessGrantItemWhere(item),
    select: ACCESS_GRANT_SELECT,
  });

  return { ownerId: row.ownerId, grants: toAccessGrants(grantRows) };
};
