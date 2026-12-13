import type { Prisma } from "@sam-monorepo/database/client";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.js";
import { EventErrorMessage } from "./eventErrors.js";
import { isEventUpdatable } from "./eventManageRules.js";
import {
  EVENT_MEMBERSHIP_SELECT,
  isEventViewer,
  type EventMembershipRow,
} from "./eventMembership.js";

/**
 * For the freeze window (`isEventUpdatable`), the visibility and the manage
 * tier (`isEventManager` / `isAllowedToManagePositions`)
 */
export const EVENT_MANAGE_GUARD_SELECT = {
  id: true,
  startTime: true,
  endTime: true,
  ...EVENT_MEMBERSHIP_SELECT,
} as const satisfies Prisma.EventSelect;

export type EventManageGuardRow = Prisma.EventGetPayload<{
  select: typeof EVENT_MANAGE_GUARD_SELECT;
}>;

export interface ManageableEventOptions {
  /**
   * Only for an event that the caller reads from, for example the source of a
   * copy
   */
  readonly ignoreFreeze?: boolean;
}

/**
 * A write checks the visibility too, thus a rule without the visibility (for
 * example `othersEventPosition;manage`) cannot reveal or change a restricted
 * event
 */
export const requireManageableEvent = (
  context: ApplicationContext,
  actor: Actor,
  event: EventManageGuardRow,
  isAllowed: (actor: Actor, event: EventMembershipRow) => boolean,
  { ignoreFreeze = false }: ManageableEventOptions = {},
) => {
  // `isEventViewer()` leaves `event;read` to its callers
  if (!actor.authorize("event", "read") || !isEventViewer(actor, event))
    throw new NotFoundError(EventErrorMessage.NotFound);

  if (!ignoreFreeze && !isEventUpdatable(event, context.now()))
    throw new ConflictError(EventErrorMessage.EventEnded);

  if (!isAllowed(actor, event))
    throw new ForbiddenError("The user cannot manage the event");
};
