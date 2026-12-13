import { EventVisibility, type Prisma } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  mergeAccessGrants,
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
 * The fields of the event forms and pages of today from the owner and the
 * grants of an event: the visibility with its roles and the managers. One
 * definition for the outputs of the use cases and for the app.
 */

/**
 * The owner and the grants with the citizens that the pages show. It
 * includes `EVENT_MEMBERSHIP_SELECT`, thus the rows also serve the checks of
 * the sets.
 */
export const EVENT_ACCESS_SELECT = {
  ownerId: true,
  owner: { select: CITIZEN_REFERENCE_SELECT },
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
export const isPublicEventGrants = (grants: readonly AccessGrant[]) =>
  grants.some(({ grantee }) => grantee.kind === AccessGranteeKind.Everyone);

export const getEventVisibility = (event: EventGrantsInput): EventVisibility =>
  isPublicEventGrants(toAccessGrants(event.accessGrants))
    ? EventVisibility.PUBLIC
    : EventVisibility.RESTRICTED;

/**
 * The roles of the View grants: the visibility roles of the form. A role of a
 * Manage grant manages the event and is not a visibility role.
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
 * The grants of the visibility of the form, with the Manage grants of the
 * event: a change of the visibility keeps the managers. A manager keeps the
 * higher level.
 */
export const replaceEventViewGrants = (
  grants: readonly AccessGrant[],
  viewGrants: readonly AccessGrant[],
): AccessGrant[] =>
  mergeAccessGrants([
    ...grants.filter(({ level }) => level === AccessLevel.Manage),
    ...viewGrants,
  ]);

/**
 * The rows of grants before their write, for the checks of the sets on the
 * values of an update (see `closeOpenApplications()`)
 */
export const toAccessGrantRows = (
  grants: readonly AccessGrant[],
): AccessGrantRow[] =>
  grants.map(({ grantee, level }) => ({
    ...toAccessGrantGranteeColumns(grantee),
    level: toAccessGrantLevel(level),
  }));
