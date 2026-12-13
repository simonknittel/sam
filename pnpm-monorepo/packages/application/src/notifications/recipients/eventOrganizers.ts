import { EventMembershipSet, type PermissionSet } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import {
  buildEventMemberCandidatesWhere,
  EVENT_MEMBERSHIP_SELECT,
  WITHOUT_EVENT_MANAGE_PERMISSION,
  type EventMembershipRow,
} from "../../events/eventMembership.js";
import {
  findEventMemberRecipients,
  type EventNotificationRecipients,
  type EventRecipientOptions,
} from "./eventRecipients.js";
import type { Recipient } from "./recipient.js";

/**
 * The owner and the managers of the event: the citizens of the Manage grants
 * and the members of the roles of the Manage grants. The holders of
 * `event;manage` and `othersEventPosition;manage` manage every event, but
 * they get the notifications of the organizers only as an owner or a
 * manager of the event.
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
    WITHOUT_EVENT_MANAGE_PERMISSION,
    buildEventMemberCandidatesWhere(
      EventMembershipSet.Managers,
      event,
      WITHOUT_EVENT_MANAGE_PERMISSION,
    ),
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
      select: { id: true, name: true, ...EVENT_MEMBERSHIP_SELECT },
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
