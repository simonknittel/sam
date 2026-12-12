import { EventMembershipSet, type PermissionSet } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import {
  buildEventMemberCandidatesWhere,
  EVENT_MEMBERSHIP_SELECT,
  type EventMembershipRow,
} from "../../events/eventMembership.js";
import {
  findEventMemberRecipients,
  type EventNotificationRecipients,
  type EventRecipientOptions,
} from "./eventRecipients.js";
import type { Recipient } from "./recipient.js";

export const EVENT_ORGANIZER_SELECT = EVENT_MEMBERSHIP_SELECT;

/**
 * The managers of the event (see `isEventManager()`): the owner, the holders
 * of a Manage grant and the holders of `event;manage`. The holders of
 * `othersEventPosition;manage` are not managers: they are too many.
 */
export const findEventOrganizers = (
  context: ApplicationContext,
  event: EventMembershipRow,
  options: EventRecipientOptions,
): Promise<Recipient[]> =>
  findEventMemberRecipients(
    context,
    event,
    EventMembershipSet.Managers,
    buildEventMemberCandidatesWhere(EventMembershipSet.Managers, event),
    options,
  );

export interface FindEventOrganizerRecipientsInput {
  readonly eventId: string;
  readonly citizenId: string;
}

export interface EventOrganizerRecipients extends EventNotificationRecipients {
  readonly citizen: { readonly handle: string | null };
}

export const findEventOrganizerRecipients = async (
  context: ApplicationContext,
  input: FindEventOrganizerRecipientsInput,
  additionalPermissionSets: readonly PermissionSet[] = [],
): Promise<EventOrganizerRecipients | null> => {
  const [event, citizen] = await Promise.all([
    context.prisma.event.findUnique({
      where: { id: input.eventId },
      select: { id: true, name: true, ...EVENT_ORGANIZER_SELECT },
    }),
    context.prisma.citizen.findUnique({
      where: { id: input.citizenId },
      select: { handle: true },
    }),
  ]);
  if (!event) return null;

  return {
    event: { id: event.id, name: event.name },
    citizen: { handle: citizen?.handle ?? null },
    recipients: await findEventOrganizers(context, event, {
      excludedCitizenId: input.citizenId,
      additionalPermissionSets,
    }),
  };
};
