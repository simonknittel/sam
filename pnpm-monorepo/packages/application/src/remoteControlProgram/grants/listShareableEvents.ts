import type { Prisma } from "@sam-monorepo/database/client";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import {
  buildVisibleEventsWhere,
  toEventViewer,
} from "../../events/eventVisibility.js";
import { getNotEndedEventsWhere } from "../../events/openEvents.js";
import { withSpan } from "../../withSpan.js";
import {
  createEventOfMemberWhere,
  toEventMember,
} from "../access/eventMembers.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import type { ShareGrantEvent } from "./ownShareGrant.js";

/**
 * A citizen takes part in some events at the same time. 50 is far above
 * this, and keeps the list of the picker short.
 */
const MAXIMUM_SHAREABLE_EVENTS = 50;

/**
 * The events that the owner can select for the grantee kind
 * "event_participants": the events where the owner is an active participant,
 * a manager or the organizer, and which the owner can see (`event;read` and
 * the visibility of the event). The permission `event;manage` does not make
 * the owner a member. Null without `event;read`.
 */
export const createShareableEventWhere = (
  actor: Actor,
  ownerCitizenId: string,
): Prisma.EventWhereInput | null => {
  if (!actor.authorize("event", "read")) return null;

  return {
    AND: [
      createEventOfMemberWhere(toEventMember(ownerCitizenId, actor)),
      buildVisibleEventsWhere(toEventViewer(actor)),
    ],
  };
};

export interface ShareableEvents {
  /** The earliest start first */
  readonly events: ShareGrantEvent[];
}

/**
 * The events of `createShareableEventWhere()` of the owner (the actor) that
 * did not end, for the picker of the sharing popover. `createShareGrant()`
 * accepts the same events.
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen, or
 * for an admin who assumes the user (`RemoteControlProgramErrorMessage`)
 */
export const listShareableEvents = (
  context: ApplicationContext,
  actor: Actor,
): Promise<ShareableEvents> =>
  withSpan(context, "listShareableEvents", async () => {
    const citizen = requireRemoteControlProgramUse(actor);
    const shareableEventWhere = createShareableEventWhere(actor, citizen.id);
    if (!shareableEventWhere) return { events: [] };

    const events = await context.prisma.event.findMany({
      where: {
        AND: [shareableEventWhere, getNotEndedEventsWhere(context.now())],
      },
      orderBy: [{ startTime: "asc" }, { id: "asc" }],
      take: MAXIMUM_SHAREABLE_EVENTS,
      select: { id: true, name: true, startTime: true },
    });

    return { events };
  });
