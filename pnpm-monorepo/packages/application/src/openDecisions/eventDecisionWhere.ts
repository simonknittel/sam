import type { Prisma } from "@sam-monorepo/database/client";
import { FALLBACK_EVENT_DURATION_MILLISECONDS } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";

/**
 * The events in which the actor can be an organizer (see
 * `isEventOrganizer()` in `eventManageRules.ts`). Only a filter of the
 * database before the rule itself: the sources check each event with the
 * rule of the use case.
 */
export const buildOrganizerPreFilter = (
  actor: Actor,
): Prisma.EventWhereInput => {
  const conditions: Prisma.EventWhereInput[] = [];

  if (actor.citizen !== null)
    conditions.push(
      { createdById: actor.citizen.id },
      { managers: { some: { id: actor.citizen.id } } },
    );

  if (actor.discordUserId !== null)
    conditions.push({ discordCreatorId: actor.discordUserId });

  return { OR: conditions };
};

/**
 * The events that did not end (see `isEventUpdatable()`). Only a filter of the
 * database before the rule itself, like `buildOrganizerPreFilter()`.
 */
export const buildNotEndedPreFilter = (now: Date): Prisma.EventWhereInput => ({
  OR: [
    { endTime: { gt: now } },
    {
      endTime: null,
      startTime: {
        gt: new Date(now.getTime() - FALLBACK_EVENT_DURATION_MILLISECONDS),
      },
    },
  ],
});
