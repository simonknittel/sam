import { EventVisibility, type Prisma } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  type AccessGrant,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrantGranteeColumns,
  toAccessGrantLevel,
  toAccessGrants,
  type AccessGrantRow,
} from "../access/accessGrantRows.js";
import { CITIZEN_REFERENCE_SELECT } from "../citizenReference.js";

/**
 * The fields of the event forms and pages from the owner and the grants of
 * an event: the visibility with its roles and the managers. One definition
 * for the outputs of the use cases and for the app.
 */

/**
 * The grants (also the owner grant) with the citizens that the pages show
 * (see `getAccessOwner()` and `toAccessManagerRows()`). It includes
 * `EVENT_MEMBERSHIP_SELECT`, thus the rows also serve the checks of the sets.
 */
export const EVENT_ACCESS_SELECT = {
  deletedAt: true,
  accessGrants: {
    select: {
      ...ACCESS_GRANT_SELECT,
      granteeCitizen: { select: CITIZEN_REFERENCE_SELECT },
    },
  },
} as const satisfies Prisma.EventSelect;

type EventGrantsInput = { readonly accessGrants: readonly AccessGrantRow[] };

/** An "everyone" grant makes the event public */
const isPublicEventGrants = (grants: readonly AccessGrant[]) =>
  grants.some(({ grantee }) => grantee.kind === AccessGranteeKind.Everyone);

export const getEventVisibility = (event: EventGrantsInput): EventVisibility =>
  isPublicEventGrants(toAccessGrants(event.accessGrants))
    ? EventVisibility.PUBLIC
    : EventVisibility.RESTRICTED;

/**
 * The roles of the View grants: the visibility roles of the form (see
 * `AccessGrantsPerGrantee.OnePerLevel`)
 */
export const getVisibilityRoleIdsOfGrants = (
  grants: readonly AccessGrant[],
): string[] =>
  grants.flatMap(({ grantee, level }) =>
    grantee.kind === AccessGranteeKind.Role && level === AccessLevel.View
      ? [grantee.roleId]
      : [],
  );

export const getEventVisibilityRoleIds = (event: EventGrantsInput): string[] =>
  getVisibilityRoleIdsOfGrants(toAccessGrants(event.accessGrants));

/**
 * The View grants of the form in place of the View grants of the event. The
 * Manage grants stay (see `AccessGrantsPerGrantee.OnePerLevel`).
 */
export const replaceEventViewGrants = (
  grants: readonly AccessGrant[],
  viewGrants: readonly AccessGrant[],
): AccessGrant[] => [
  ...grants.filter(({ level }) => level !== AccessLevel.View),
  ...viewGrants,
];

/**
 * The rows of the grants and of the owner grant before their write, for the
 * checks of the sets on the values of an update (see
 * `closeOpenApplications()`)
 */
export const toAccessGrantRows = (
  grants: readonly AccessGrant[],
  ownerId: string | null,
): AccessGrantRow[] =>
  [
    ...grants,
    ...(ownerId === null
      ? []
      : [
          {
            grantee: { kind: AccessGranteeKind.Citizen, citizenId: ownerId },
            level: AccessLevel.Owner,
          } as const,
        ]),
  ].map(({ grantee, level }) => ({
    ...toAccessGrantGranteeColumns(grantee),
    level: toAccessGrantLevel(level),
  }));
