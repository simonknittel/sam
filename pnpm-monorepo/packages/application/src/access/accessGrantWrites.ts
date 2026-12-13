import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  type Prisma,
} from "@sam-monorepo/database/client";
import type { AccessGrant } from "@sam-monorepo/domain";
import {
  buildAccessGrantItemWhere,
  toAccessGrantCreateData,
  type AccessGrantItem,
} from "./accessGrantRows.js";
import { writeLegacyAccessGrants } from "./legacyAccessStorage.js";

/**
 * Replaces all grants of the item. Prisma cannot target the expression
 * indexes `AccessGrant_<item column>_grantee_key` in an upsert, thus the
 * write deletes and creates. A second grant for the same grantee (on an
 * event: of the same level) fails with P2002: the callers merge the grants
 * (`mergeAccessGrants()`) or refuse them (`findAccessGrantsProblem()`). Run it on the transaction of the other
 * writes of the item. Write the settings of a page before: the old storage of
 * a briefing page comes from both.
 */
export const replaceAccessGrantsInTransaction = async (
  transaction: Prisma.TransactionClient,
  item: AccessGrantItem,
  grants: readonly AccessGrant[],
  createdById: string | null,
): Promise<void> => {
  await transaction.accessGrant.deleteMany({
    where: buildAccessGrantItemWhere(item),
  });
  if (grants.length > 0)
    await transaction.accessGrant.createMany({
      data: grants.map((grant) =>
        toAccessGrantCreateData(item, grant, createdById),
      ),
    });

  await writeLegacyAccessGrants(transaction, item, grants);
};

/**
 * The owner manages already, thus a new owner keeps no own citizen Manage
 * grant on the item. Call it in the transaction of the owner write.
 *
 * @returns Whether a grant was removed
 */
export const deleteOwnerManageGrant = async (
  transaction: Prisma.TransactionClient,
  item: AccessGrantItem,
  ownerId: string,
): Promise<boolean> => {
  const { count } = await transaction.accessGrant.deleteMany({
    where: {
      ...buildAccessGrantItemWhere(item),
      granteeKind: AccessGrantGranteeKind.citizen,
      granteeCitizenId: ownerId,
      level: AccessGrantLevel.manage,
    },
  });

  return count > 0;
};
