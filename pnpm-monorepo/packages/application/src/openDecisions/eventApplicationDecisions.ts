import { EventSource } from "@sam-monorepo/database/browser";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { OPEN_APPLICATION_WHERE } from "../events/eventApplicationStatus.js";
import { EVENT_MANAGE_GUARD_SELECT } from "../events/eventManageGuard.js";
import { isEventUpdatable } from "../events/eventManageRules.js";
import {
  buildManagedEventsWhere,
  isEventManager,
  isEventViewer,
} from "../events/eventMembership.js";
import { getNotEndedEventsWhere } from "../events/openEvents.js";
import type { OpenDecisionSource } from "./openDecision.js";

/** The permission of `approveEventApplications()` and `declineEventApplications()` */
const mayRead = (actor: Actor) => actor.authorize("event", "read");

/**
 * The open applications of the events whose applications the actor can
 * approve or decline, with the checks of `requireAnswerableApplications()` in
 * `answerEventApplications.ts`. There are few such events (they did not end
 * yet), thus the source checks them in memory with the rules of the use case.
 */
const count = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<number> => {
  const now = context.now();

  const events = await context.prisma.event.findMany({
    where: {
      AND: [
        buildManagedEventsWhere(actor),
        getNotEndedEventsWhere(now),
        {
          source: EventSource.APP,
          participationEnabled: true,
          applications: { some: OPEN_APPLICATION_WHERE },
        },
      ],
    },
    select: {
      ...EVENT_MANAGE_GUARD_SELECT,
      _count: { select: { applications: { where: OPEN_APPLICATION_WHERE } } },
    },
  });

  return events
    .filter(
      (event) =>
        isEventViewer(actor, event) &&
        isEventUpdatable(event, now) &&
        isEventManager(actor, event),
    )
    .reduce((sum, event) => sum + event._count.applications, 0);
};

export const EVENT_APPLICATION_DECISIONS: OpenDecisionSource = {
  mayRead,
  count,
};
