import type { Prisma } from "@sam-monorepo/database/client";
import { ACTIVE_CITIZEN_WHERE } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  getOrganizedEventsWhere,
  isAllowedToManagePositions,
  isEventUpdatable,
} from "../events/eventManageRules.js";
import {
  buildVisibleEventsWhere,
  canActorSeeEvent,
  toEventViewer,
} from "../events/eventVisibility.js";
import { getNotEndedEventsWhere } from "../events/openEvents.js";
import {
  hasLineupPermissions,
  LINEUP_EVENT_SELECT,
} from "../lineup/lineupGuards.js";
import {
  createInMemoryDecisionSource,
  getOldestDate,
  type OpenDecisionGroup,
} from "./openDecision.js";

/**
 * An application waits while its position has no citizen: the assignment
 * decides it, and the applications stay. `assignEventPosition()` assigns only
 * an active citizen.
 */
const OPEN_POSITION_APPLICATION_WHERE = {
  citizen: ACTIVE_CITIZEN_WHERE,
} as const satisfies Prisma.EventPositionApplicationWhereInput;

/**
 * The events with open applications for positions that the actor can assign,
 * with the checks of `requireManageableEventPosition()`. Like the event
 * applications, the source checks the few events in memory with the rules of
 * the use case. One decision is one position: one assignment decides all of
 * its applications.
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
        actor.authorize("othersEventPosition", "manage")
          ? {}
          : getOrganizedEventsWhere(actor),
        {
          participationEnabled: true,
          positions: {
            some: {
              citizenId: null,
              applications: { some: OPEN_POSITION_APPLICATION_WHERE },
            },
          },
        },
      ],
    },
    select: {
      ...LINEUP_EVENT_SELECT,
      positions: {
        where: { citizenId: null },
        select: {
          applications: {
            where: OPEN_POSITION_APPLICATION_WHERE,
            select: { createdAt: true },
          },
        },
      },
    },
  });

  return events.flatMap((event): OpenDecisionGroup[] => {
    const openPositions = event.positions.filter(
      (position) => position.applications.length > 0,
    );
    const oldestAt = getOldestDate(
      openPositions.flatMap((position) =>
        position.applications.map((application) => application.createdAt),
      ),
    );
    if (
      oldestAt === null ||
      !canActorSeeEvent(actor, event) ||
      !isEventUpdatable(event, now) ||
      !isAllowedToManagePositions(actor, event)
    )
      return [];

    return [
      {
        subjectId: event.id,
        subjectName: event.name,
        count: openPositions.length,
        oldestAt,
      },
    ];
  });
};

/** The permissions of `requireManageableEventPosition()` */
export const LINEUP_APPLICATION_DECISIONS = createInMemoryDecisionSource(
  hasLineupPermissions,
  loadGroups,
);
