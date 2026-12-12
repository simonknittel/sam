import { EventSource } from "@sam-monorepo/database/browser";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { OPEN_APPLICATION_WHERE } from "../events/eventApplicationStatus.js";
import { VISIBLE_EVENT_MANAGE_GUARD_SELECT } from "../events/eventManageGuard.js";
import {
  getOrganizedEventsWhere,
  isAllowedToManageEvent,
  isEventUpdatable,
} from "../events/eventManageRules.js";
import {
  buildVisibleEventsWhere,
  canActorSeeEvent,
  toEventViewer,
} from "../events/eventVisibility.js";
import { getNotEndedEventsWhere } from "../events/openEvents.js";
import {
  createInMemoryDecisionSource,
  getOldestDate,
  type OpenDecisionGroup,
} from "./openDecision.js";

/** The permission of `approveEventApplications()` and `declineEventApplications()` */
const mayRead = (actor: Actor) => actor.authorize("event", "read");

/**
 * The events with open applications that the actor can approve or decline,
 * with the checks of `requireAnswerableApplications()` in
 * `answerEventApplications.ts`. There are few such events (they did not end
 * yet), thus the source checks them in memory with the rules of the use case.
 */
const loadGroups = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<OpenDecisionGroup[]> => {
  const now = context.now();

  const events = await context.prisma.event.findMany({
    where: {
      AND: [
        buildVisibleEventsWhere(toEventViewer(actor)),
        getNotEndedEventsWhere(now),
        actor.authorize("event", "manage")
          ? {}
          : getOrganizedEventsWhere(actor),
        {
          source: EventSource.APP,
          participationEnabled: true,
          applications: { some: OPEN_APPLICATION_WHERE },
        },
      ],
    },
    select: {
      ...VISIBLE_EVENT_MANAGE_GUARD_SELECT,
      name: true,
      applications: {
        where: OPEN_APPLICATION_WHERE,
        select: { createdAt: true },
      },
    },
  });

  return events.flatMap((event): OpenDecisionGroup[] => {
    const oldestAt = getOldestDate(
      event.applications.map((application) => application.createdAt),
    );
    if (
      oldestAt === null ||
      !canActorSeeEvent(actor, event) ||
      !isEventUpdatable(event, now) ||
      !isAllowedToManageEvent(actor, event)
    )
      return [];

    return [
      {
        subjectId: event.id,
        subjectName: event.name,
        count: event.applications.length,
        oldestAt,
      },
    ];
  });
};

export const EVENT_APPLICATION_DECISIONS = createInMemoryDecisionSource(
  mayRead,
  loadGroups,
);
