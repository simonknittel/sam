import type { Prisma } from "@sam-monorepo/database/client";
import {
  ACTIVE_CITIZEN_WHERE,
  GranteeKind,
  GrantOperation,
  type ActionCapabilityId,
  type CapabilityId,
  type ShareGrantSource,
} from "@sam-monorepo/domain";

/** The columns of a grant that the rule of the access reads */
export const SHARE_GRANT_SOURCE_SELECT = {
  id: true,
  ownerId: true,
  granteeKind: true,
  granteeCitizenId: true,
  granteeEventId: true,
  granteeRoles: { select: { roleId: true } },
  capabilityIds: true,
  operations: true,
  actionNames: true,
  startsAt: true,
  endsAt: true,
  revokedAt: true,
} as const satisfies Record<keyof ShareGrantSource, unknown> &
  Prisma.ShareGrantSelect;

/**
 * Leaves out the grants whose roles were all deleted, and the grants whose
 * event was deleted (`deletedAt`). They give no access, and the owner does
 * not see them.
 */
export const GRANT_WITH_GRANTEE_WHERE = {
  NOT: [
    { granteeKind: GranteeKind.role, granteeRoles: { none: {} } },
    {
      granteeKind: GranteeKind.event_participants,
      granteeEvent: { is: { deletedAt: { not: null } } },
    },
  ],
} as const satisfies Prisma.ShareGrantWhereInput;

/**
 * The live grants and the history grants of owners that are not deleted,
 * which give at least one of the capabilities and are valid at the time. The filter only makes
 * the query small: `getEffectiveReadAccess()` of the domain applies the full
 * rule again.
 */
export const createReadableGrantWhere = (
  capabilityIds: readonly CapabilityId[],
  now: Date,
): Prisma.ShareGrantWhereInput => ({
  owner: ACTIVE_CITIZEN_WHERE,
  capabilityIds: { hasSome: [...capabilityIds] },
  operations: { hasSome: [GrantOperation.Read, GrantOperation.ReadHistory] },
  revokedAt: null,
  startsAt: { lte: now },
  OR: [{ endsAt: null }, { endsAt: { gt: now } }],
  ...GRANT_WITH_GRANTEE_WHERE,
});

/**
 * The grants for actions of the owner, if the owner is not deleted, which
 * give the capability and are valid at the time. Null: the grants of all
 * owners. The filter only makes the query small:
 * `getEffectiveRequestAccess()` of the domain applies the full rule again.
 */
export const createRequestableGrantWhere = (
  ownerCitizenId: string | null,
  capabilityId: ActionCapabilityId,
  now: Date,
): Prisma.ShareGrantWhereInput => ({
  ...(ownerCitizenId !== null && { ownerId: ownerCitizenId }),
  owner: ACTIVE_CITIZEN_WHERE,
  capabilityIds: { has: capabilityId },
  operations: { has: GrantOperation.Request },
  revokedAt: null,
  startsAt: { lte: now },
  OR: [{ endsAt: null }, { endsAt: { gt: now } }],
  ...GRANT_WITH_GRANTEE_WHERE,
});
