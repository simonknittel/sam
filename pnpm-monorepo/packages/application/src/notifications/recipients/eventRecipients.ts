import type { Prisma } from "@sam-monorepo/database/client";
import {
  EventMembershipSet,
  type EventMembershipOptions,
  type PermissionSet,
} from "@sam-monorepo/domain";
import { LOGIN_MANAGE_PERMISSION_SET } from "../../auth/clearedCitizens.js";
import { findCitizensWithPermissions } from "../../auth/effectivePermissionsOfCitizens.js";
import type { ApplicationContext } from "../../context.js";
import {
  isInEventSet,
  toEventMemberIdentityOfCitizen,
  WITH_EVENT_MANAGE_PERMISSION,
  WITHOUT_EVENT_MANAGE_PERMISSION,
  type EventMembershipRow,
} from "../../events/eventMembership.js";
import type { Recipient } from "./recipient.js";

export interface EventNotificationRecipients {
  readonly event: { readonly id: string; readonly name: string };
  readonly recipients: Recipient[];
}

const EVENT_RECIPIENT_PERMISSION_SETS = [
  LOGIN_MANAGE_PERMISSION_SET,
  { resource: "event", operation: "read" },
] as const satisfies readonly PermissionSet[];

export interface EventRecipientOptions {
  /** The citizen who caused the notification gets none */
  readonly excludedCitizenId?: string | null;
  /**
   * The permissions of the page that the notification links to, in addition
   * to the permissions of the event page. For example, the lineup page also
   * needs `ship;read`.
   */
  readonly additionalPermissionSets?: readonly PermissionSet[];
}

/**
 * The citizens of `where` in the set of the event. A viewer needs the
 * permissions of the event page, thus each set needs them: the holders of a
 * Manage grant without `event;read` cannot open the event.
 */
export const findEventMemberRecipients = async (
  context: ApplicationContext,
  event: EventMembershipRow,
  set: EventMembershipSet.Managers | EventMembershipSet.Viewers,
  membershipOptions: EventMembershipOptions,
  where: Prisma.CitizenWhereInput,
  {
    excludedCitizenId = null,
    additionalPermissionSets = [],
  }: EventRecipientOptions = {},
): Promise<Recipient[]> => {
  const citizens = await findCitizensWithPermissions(
    context,
    excludedCitizenId === null
      ? where
      : { AND: [where, { id: { not: excludedCitizenId } }] },
    [...EVENT_RECIPIENT_PERMISSION_SETS, ...additionalPermissionSets],
  );

  return Array.from(citizens)
    .filter(([citizenId, permissions]) =>
      isInEventSet(
        set,
        event,
        toEventMemberIdentityOfCitizen(citizenId, permissions),
        { options: membershipOptions },
      ),
    )
    .map(([citizenId]) => ({ citizenId }));
};

/**
 * A broadcast to the citizens of `where` who see the event: the rule of the
 * event page of the app, but without `event;manage`. A holder who sees a
 * restricted event only through this permission does not get every
 * notification of the event.
 */
export const findEventRecipients = (
  context: ApplicationContext,
  event: EventMembershipRow,
  where: Prisma.CitizenWhereInput,
  options: EventRecipientOptions = {},
): Promise<Recipient[]> =>
  findEventMemberRecipients(
    context,
    event,
    EventMembershipSet.Viewers,
    WITHOUT_EVENT_MANAGE_PERMISSION,
    where,
    options,
  );

/**
 * A notification that a manager sends to one citizen on purpose (for
 * example an invitation or a position): the rule of the event page of the
 * app, with `event;manage`. Empty when the citizen cannot see the event.
 */
export const findEventAddresseeRecipients = (
  context: ApplicationContext,
  event: EventMembershipRow,
  citizenId: string,
  additionalPermissionSets: readonly PermissionSet[] = [],
): Promise<Recipient[]> =>
  findEventMemberRecipients(
    context,
    event,
    EventMembershipSet.Viewers,
    WITH_EVENT_MANAGE_PERMISSION,
    { id: citizenId },
    { additionalPermissionSets },
  );
