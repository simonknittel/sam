import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  type Prisma,
} from "@sam-monorepo/database/client";
import {
  getAccessItemKindConfiguration,
  hasAccessOwner,
  type AccessItemKind,
} from "@sam-monorepo/domain";
import { ConflictError } from "../errors.js";
import { AccessErrorMessage } from "./accessErrors.js";
import {
  buildAccessGrantItemWhere,
  getAccessGrantItemColumn,
  type AccessGrantItem,
} from "./accessGrantRows.js";
import { writeLegacyOwner } from "./legacyAccessStorage.js";

/**
 * The owner of an item is its grant of the level Owner (see
 * `AccessLevel.Owner`). The database allows only a citizen and at most one
 * owner grant for each item. The domain keeps the owner apart from the other
 * grants (`AccessItem.ownerId`): `toAccessGrants()` leaves the owner grant
 * out, and `getAccessOwnerId()` reads it from the same rows.
 */

/** The owner grant among the grants of an item */
export const ACCESS_OWNER_GRANT_WHERE = {
  level: AccessGrantLevel.owner,
} as const satisfies Prisma.AccessGrantWhereInput;

/** All grants of an item except the owner grant */
export const ACCESS_GRANTS_WITHOUT_OWNER_WHERE = {
  level: { not: AccessGrantLevel.owner },
} as const satisfies Prisma.AccessGrantWhereInput;

/**
 * The items whose owner is the citizen, in the where of an event, an event
 * template, a task or a wiki page. The index on the citizen and the level of
 * `AccessGrant` serves it.
 */
export const buildOwnedAccessItemWhere = (citizenId: string) => ({
  accessGrants: {
    some: { ...ACCESS_OWNER_GRANT_WHERE, granteeCitizenId: citizenId },
  },
});

/** @throws Error for a kind without an owner, for example a briefing page */
const requireAccessOwnerKind = (kind: AccessItemKind) => {
  if (!hasAccessOwner(getAccessItemKindConfiguration(kind)))
    throw new Error(`The access item kind ${kind} has no owner`);
};

/**
 * The owner grant of a new item, for the nested create of the item:
 * `accessGrants: { create: toAccessOwnerGrantData(...) }`
 */
export const toAccessOwnerGrantData = (
  kind: AccessItemKind,
  ownerId: string,
  createdById: string | null,
) => {
  requireAccessOwnerKind(kind);

  return {
    granteeKind: AccessGrantGranteeKind.citizen,
    granteeCitizenId: ownerId,
    level: AccessGrantLevel.owner,
    createdById,
  } as const;
};

/** The owner grant of an existing item */
export const toAccessOwnerGrantCreateData = (
  item: AccessGrantItem,
  ownerId: string,
  createdById: string | null,
): Prisma.AccessGrantCreateManyInput => ({
  [getAccessGrantItemColumn(item.kind)]: item.id,
  ...toAccessOwnerGrantData(item.kind, ownerId, createdById),
});

/**
 * The owner has full access, thus a new owner keeps no own citizen grant on
 * the item (see `removeOwnerGrants()`). On the kinds with one grant for each
 * grantee, the unique index also refuses the owner grant beside such a
 * grant. Call it in the transaction of the owner write.
 *
 * @returns Whether a grant was removed
 */
export const deleteOwnerGrants = async (
  transaction: Prisma.TransactionClient,
  item: AccessGrantItem,
  ownerId: string,
): Promise<boolean> => {
  const { count } = await transaction.accessGrant.deleteMany({
    where: {
      ...buildAccessGrantItemWhere(item),
      ...ACCESS_GRANTS_WITHOUT_OWNER_WHERE,
      granteeKind: AccessGrantGranteeKind.citizen,
      granteeCitizenId: ownerId,
    },
  });

  return count > 0;
};

export interface AccessOwnerChange {
  /** The owner that the actor saw. Null: no owner. */
  readonly previousOwnerId: string | null;
  /** Null: no owner, for example a wiki page that inherits its owner */
  readonly ownerId: string | null;
  readonly createdById: string | null;
}

/**
 * Moves the owner grant of an existing item, also the old storage of the
 * owner. Call it in the transaction that locked the item. The citizen grants
 * of the new owner go first (see `deleteOwnerGrants()`).
 *
 * @returns Whether a citizen grant of the new owner was removed
 * @throws ConflictError when the owner is no longer the previous owner
 */
export const writeAccessOwnerInTransaction = async (
  transaction: Prisma.TransactionClient,
  item: AccessGrantItem,
  { previousOwnerId, ownerId, createdById }: AccessOwnerChange,
): Promise<boolean> => {
  requireAccessOwnerKind(item.kind);
  const ownerGrantWhere = {
    ...buildAccessGrantItemWhere(item),
    ...ACCESS_OWNER_GRANT_WHERE,
  };

  const isOwnerChanged =
    previousOwnerId === null
      ? (await transaction.accessGrant.count({ where: ownerGrantWhere })) > 0
      : (
          await transaction.accessGrant.deleteMany({
            where: { ...ownerGrantWhere, granteeCitizenId: previousOwnerId },
          })
        ).count === 0;
  if (isOwnerChanged) throw new ConflictError(AccessErrorMessage.OwnerChanged);

  const removedGrants =
    ownerId !== null && (await deleteOwnerGrants(transaction, item, ownerId));
  if (ownerId !== null)
    await transaction.accessGrant.create({
      data: toAccessOwnerGrantCreateData(item, ownerId, createdById),
      select: { id: true },
    });
  await writeLegacyOwner(transaction, item, ownerId);

  return removedGrants;
};
