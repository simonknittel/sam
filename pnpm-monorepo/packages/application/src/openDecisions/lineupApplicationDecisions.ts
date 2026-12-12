import type { Prisma } from "@sam-monorepo/database/client";
import { ACTIVE_CITIZEN_WHERE } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  isAllowedToManagePositions,
  isEventUpdatable,
} from "../events/eventManageRules.js";
import {
  buildVisibleEventsWhere,
  canActorSeeEvent,
  toEventViewer,
} from "../events/eventVisibility.js";
import {
  LINEUP_EVENT_SELECT,
  LINEUP_PERMISSION_SETS,
} from "../lineup/lineupGuards.js";
import {
  buildNotEndedPreFilter,
  buildOrganizerPreFilter,
} from "./eventDecisionWhere.js";
import {
  getOldestDate,
  limitOpenDecisionGroups,
  OpenDecisionKind,
  sumOpenDecisionCounts,
  type OpenDecisionGroup,
  type OpenDecisionSource,
} from "./openDecision.js";

/** The permissions of `requireManageableEventPosition()` */
const mayRead = (actor: Actor) =>
  LINEUP_PERMISSION_SETS.every(({ resource, operation }) =>
    actor.authorize(resource, operation),
  );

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
        buildNotEndedPreFilter(now),
        actor.authorize("othersEventPosition", "manage")
          ? {}
          : buildOrganizerPreFilter(actor),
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
        kind: OpenDecisionKind.LineupPositionApplication,
        subjectId: event.id,
        subjectName: event.name,
        count: openPositions.length,
        oldestAt,
      },
    ];
  });
};

export const LINEUP_APPLICATION_DECISIONS: OpenDecisionSource = {
  mayRead,
  count: async (context, actor) =>
    sumOpenDecisionCounts(await loadGroups(context, actor)),
  list: async (context, actor) =>
    limitOpenDecisionGroups(await loadGroups(context, actor)),
};
