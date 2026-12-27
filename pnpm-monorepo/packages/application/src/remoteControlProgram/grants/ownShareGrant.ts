import type { Prisma } from "@sam-monorepo/database/client";
import {
  CapabilityId,
  GranteeKind,
  GrantOperation,
  toKnownGameActionNames,
  type GameActionName,
} from "@sam-monorepo/domain";
import {
  CITIZEN_REFERENCE_SELECT,
  toCitizenReference,
  toCitizenReferences,
  type CitizenReference,
} from "../../citizenReference.js";
import { GRANT_WITH_GRANTEE_WHERE } from "../access/shareGrantSource.js";

/**
 * The active grants of one owner, of both kinds together. The sharing
 * popover shows all of them without pages, and each delivery of new entries
 * of the owner loads the valid grants of the owner
 * (`loadReadAccessToOwner()`), thus the limit keeps the lists and this query
 * small. An owner usually shares with some citizens, some roles and
 * everyone. 50 is far above this, and stops a defect or a script from making
 * an unlimited number of active grants.
 */
export const MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER = 50;

export interface ShareGrantRole {
  readonly id: string;
  readonly name: string;
}

export interface ShareGrantEvent {
  readonly id: string;
  readonly name: string;
  readonly startTime: Date;
}

/** The exceptions of a grant with more than one grantee */
interface ShareGrantExceptions {
  /**
   * By handle, without the deleted citizens. They get no access from this
   * grant.
   */
  readonly excludedCitizens: CitizenReference[];
}

/** Who a grant gives access to, for the display */
export type ShareGrantGrantee =
  | {
      readonly kind: typeof GranteeKind.citizen;
      /** Null when the citizen was deleted: the grant gives no access */
      readonly citizen: CitizenReference | null;
    }
  | ({
      readonly kind: typeof GranteeKind.role;
      /** By name, at least one */
      readonly roles: ShareGrantRole[];
    } & ShareGrantExceptions)
  | ({ readonly kind: typeof GranteeKind.everyone } & ShareGrantExceptions)
  | ({
      readonly kind: typeof GranteeKind.event_participants;
      /** Not deleted, else the grant is not active */
      readonly event: ShareGrantEvent;
    } & ShareGrantExceptions);

/** A grant of the owner, for the section "Shared with others" */
export interface OwnShareGrant {
  readonly id: string;
  readonly grantee: ShareGrantGrantee;
  readonly capabilityIds: CapabilityId[];
  /** The kind of the grant (decision 30): a live grant, a history grant or a grant for actions */
  readonly operation: GrantOperation;
  /**
   * Only for a grant for actions: the game actions that the grantee can
   * request, in the order of `GAME_ACTIONS` (decision 67). Empty for the
   * other grants.
   */
  readonly actionNames: GameActionName[];
  /** A live grant and a grant for actions can start in the past, inside the live window (decision 8), and in the future. A history grant starts at its creation. */
  readonly startsAt: Date;
  /** Null: no end. The caller shows the remaining time until this time. */
  readonly endsAt: Date | null;
  readonly createdAt: Date;
}

export const OWN_SHARE_GRANT_SELECT = {
  id: true,
  granteeKind: true,
  granteeCitizen: { select: CITIZEN_REFERENCE_SELECT },
  granteeRoles: {
    select: { role: { select: { id: true, name: true } } },
    orderBy: [{ role: { name: "asc" } }, { roleId: "asc" }],
  },
  granteeEvent: { select: { id: true, name: true, startTime: true } },
  excludedCitizens: {
    select: { citizen: { select: CITIZEN_REFERENCE_SELECT } },
    orderBy: [{ citizen: { handle: "asc" } }, { citizenId: "asc" }],
  },
  capabilityIds: true,
  operations: true,
  actionNames: true,
  startsAt: true,
  endsAt: true,
  createdAt: true,
} as const satisfies Prisma.ShareGrantSelect;

type OwnShareGrantRow = Prisma.ShareGrantGetPayload<{
  select: typeof OWN_SHARE_GRANT_SELECT;
}>;

/**
 * The grants of the owner that are not revoked and did not end. This
 * includes the grants that start in the future. A grant whose roles were all
 * deleted, or whose event was deleted, gives no access, thus it is not
 * active.
 */
export const createActiveOwnShareGrantWhere = (
  ownerCitizenId: string,
  now: Date,
): Prisma.ShareGrantWhereInput => ({
  ownerId: ownerCitizenId,
  revokedAt: null,
  OR: [{ endsAt: null }, { endsAt: { gt: now } }],
  ...GRANT_WITH_GRANTEE_WHERE,
});

const toShareGrantGrantee = (row: OwnShareGrantRow): ShareGrantGrantee => {
  const kind = row.granteeKind;
  const excludedCitizens = toCitizenReferences(
    row.excludedCitizens.map(({ citizen }) => citizen),
  );

  switch (kind) {
    case GranteeKind.citizen:
      return { kind, citizen: toCitizenReference(row.granteeCitizen) };

    case GranteeKind.role:
      return {
        kind,
        roles: row.granteeRoles.map(({ role }) => role),
        excludedCitizens,
      };

    case GranteeKind.everyone:
      return { kind, excludedCitizens };

    case GranteeKind.event_participants:
      // The CHECK constraint and the cascade of the deletion keep the event
      if (!row.granteeEvent)
        throw new Error(`The event of the grant ${row.id} is missing`);

      return { kind, event: row.granteeEvent, excludedCitizens };

    default:
      throw new Error(`Unknown grantee kind: ${kind satisfies never}`);
  }
};

/** An unknown value of the database gives no access, thus the display leaves it out */
const keepKnownValues = <Value extends string>(
  knownValues: readonly Value[],
  values: readonly string[],
): Value[] =>
  values.filter((value): value is Value =>
    (knownValues as readonly string[]).includes(value),
  );

export const toOwnShareGrant = (row: OwnShareGrantRow): OwnShareGrant => ({
  id: row.id,
  grantee: toShareGrantGrantee(row),
  capabilityIds: keepKnownValues(
    Object.values(CapabilityId),
    row.capabilityIds,
  ),
  // A grant has exactly one operation (see the CHECK constraint of `ShareGrant`)
  operation:
    keepKnownValues(Object.values(GrantOperation), row.operations)[0] ??
    GrantOperation.Read,
  actionNames: toKnownGameActionNames(row.actionNames),
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  createdAt: row.createdAt,
});
