import { EventVisibility, type Prisma } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  getAccessManagers,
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
import {
  CITIZEN_REFERENCE_SELECT,
  type CitizenReferenceRow,
} from "../citizenReference.js";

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
export const getEventVisibilityRoleIds = (event: EventGrantsInput): string[] =>
  toAccessGrants(event.accessGrants).flatMap(({ grantee, level }) =>
    grantee.kind === AccessGranteeKind.Role && level === AccessLevel.View
      ? [grantee.roleId]
      : [],
  );

/** The citizens of the Manage grants, without the owner */
export const getManagerCitizenIdsOfGrants = (
  grants: readonly AccessGrant[],
): string[] =>
  grants.flatMap(({ grantee, level }) =>
    grantee.kind === AccessGranteeKind.Citizen && level === AccessLevel.Manage
      ? [grantee.citizenId]
      : [],
  );

/** The citizens of the Manage grants, without the owner */
export const getEventManagerCitizenIds = (event: EventGrantsInput): string[] =>
  getManagerCitizenIdsOfGrants(toAccessGrants(event.accessGrants));

/** The roles of the Manage grants: the members of these roles manage the event */
export const getEventManagerRoleIds = (event: EventGrantsInput): string[] => [
  ...getAccessManagers(toAccessGrants(event.accessGrants)).roleIds,
];

type EventManagerCitizensInput = {
  readonly accessGrants: readonly (AccessGrantRow & {
    readonly granteeCitizen: CitizenReferenceRow | null;
  })[];
};

/** The citizens of the Manage grants with their references, without the owner */
export const getEventManagerCitizens = (
  event: EventManagerCitizensInput,
): CitizenReferenceRow[] => {
  const managerIds = new Set(getEventManagerCitizenIds(event));

  return event.accessGrants.flatMap(({ granteeCitizen }) =>
    granteeCitizen && managerIds.has(granteeCitizen.id) ? [granteeCitizen] : [],
  );
};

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

/**
 * Locks the row of the event until the end of the transaction, like its
 * update does: a parallel change of the grants waits. Thus the grants that it
 * reads stay current until the commit.
 *
 * @throws Error when the event does not exist
 */
export const loadLockedEventAccess = async (
  transaction: Prisma.TransactionClient,
  eventId: string,
) => {
  await transaction.$queryRaw`SELECT 1 FROM "Event" WHERE "id" = ${eventId} FOR NO KEY UPDATE`;

  const event = await transaction.event.findUniqueOrThrow({
    where: { id: eventId },
    select: { ownerId: true, accessGrants: { select: ACCESS_GRANT_SELECT } },
  });

  return {
    ownerId: event.ownerId,
    grants: toAccessGrants(event.accessGrants),
  };
};
