import type { Event } from "@sam-monorepo/database/client";
import { getEventEndTime } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import { isEventManager, type EventMembershipRow } from "./eventMembership.js";

export type EventApplicationRequirementInput = EventMembershipRow &
  Pick<Event, "applicationRequired">;

/** An open invitation also signs the actor up without an application */
export const mustApplyForEvent = (
  actor: Actor,
  event: EventApplicationRequirementInput,
) => event.applicationRequired && !isEventManager(actor, event);

/** The managers of the event, and `othersEventPosition;manage` */
export const isAllowedToManagePositions = (
  actor: Actor,
  event: EventMembershipRow,
) =>
  isEventManager(actor, event) ||
  actor.authorize("othersEventPosition", "manage");

/**
 * A change of a lineup that is not published notifies nobody: the publication
 * tells each participant the own positions
 */
export const isLineupPublished = (
  event: Pick<Event, "lineupEnabled" | "participationEnabled">,
) => event.lineupEnabled && event.participationEnabled;

export const isLineupVisible = (
  actor: Actor,
  event: EventMembershipRow &
    Pick<Event, "lineupEnabled" | "participationEnabled">,
) =>
  event.participationEnabled &&
  (event.lineupEnabled || isAllowedToManagePositions(actor, event));

export const isEventUpdatable = (
  event: Pick<Event, "startTime" | "endTime">,
  now: Date,
) => getEventEndTime(event) > now;
