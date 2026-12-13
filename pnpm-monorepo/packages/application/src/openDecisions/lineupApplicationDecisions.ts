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
import type { OpenDecisionSource } from "./openDecision.js";

/**
 * An application waits while its position has no citizen: the assignment
 * decides it, and the applications stay. `assignEventPosition()` assigns only
 * an active citizen.
 */
const OPEN_POSITION_WHERE = {
  citizenId: null,
  applications: { some: { citizen: ACTIVE_CITIZEN_WHERE } },
} as const satisfies Prisma.EventPositionWhereInput;

/**
 * The empty positions with applications of the events whose positions the
 * actor can assign, with the checks of `requireManageableEventPosition()`.
 * Like the event applications, the source checks the few events in memory
 * with the rules of the use case. One decision is one position: one
 * assignment decides all of its applications.
 */
const count = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<number> => {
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
          positions: { some: OPEN_POSITION_WHERE },
        },
      ],
    },
    select: {
      ...LINEUP_EVENT_SELECT,
      _count: { select: { positions: { where: OPEN_POSITION_WHERE } } },
    },
  });

  return events
    .filter(
      (event) =>
        canActorSeeEvent(actor, event) &&
        isEventUpdatable(event, now) &&
        isAllowedToManagePositions(actor, event),
    )
    .reduce((sum, event) => sum + event._count.positions, 0);
};

export const LINEUP_APPLICATION_DECISIONS: OpenDecisionSource = {
  /** The permissions of `requireManageableEventPosition()` */
  mayRead: hasLineupPermissions,
  count,
};
