import type { Prisma } from "@sam-monorepo/database/client";
import type { AccessGrant } from "@sam-monorepo/domain";
import {
  buildAccessGrantItemWhere,
  toAccessGrantCreateData,
  type AccessGrantItem,
} from "./accessGrantRows.js";
import { ACCESS_GRANTS_WITHOUT_OWNER_WHERE } from "./accessOwner.js";
import { writeLegacyAccessGrants } from "./legacyAccessStorage.js";

/**
 * Replaces all grants of the item except the owner grant: only the creation
 * of the item and the transfer write the owner (see
 * `writeAccessOwnerInTransaction()`). Prisma cannot target the expression
 * indexes `AccessGrant_<item column>_grantee_key` in an upsert, thus the
 * write deletes and creates. A second grant for the same grantee (on an
 * event: of the same level), and on most kinds a citizen grant of the owner,
 * fails with P2002: the callers merge the grants (`mergeAccessGrants()`) or
 * refuse them (`findAccessGrantsProblem()`, `removeOwnerGrants()`). Run it
 * on the transaction of the other writes of the item. Write the settings of
 * a page before: the old storage of a briefing page comes from both.
 */
export const replaceAccessGrantsInTransaction = async (
  transaction: Prisma.TransactionClient,
  item: AccessGrantItem,
  grants: readonly AccessGrant[],
  createdById: string | null,
): Promise<void> => {
  await transaction.accessGrant.deleteMany({
    where: {
      ...buildAccessGrantItemWhere(item),
      ...ACCESS_GRANTS_WITHOUT_OWNER_WHERE,
    },
  });
  if (grants.length > 0)
    await transaction.accessGrant.createMany({
      data: grants.map((grant) =>
        toAccessGrantCreateData(item, grant, createdById),
      ),
    });

  await writeLegacyAccessGrants(transaction, item, grants);
};
