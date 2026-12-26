import type { Prisma } from "@sam-monorepo/database/client";
import { FALLBACK_EVENT_DURATION_MILLISECONDS } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import type { UnreadWhere } from "../readMarkers/unreadWhere.js";

/**
 * An event without an end leaves the filter at its start, not at
 * `getEventEndTime()`
 */
export const getOpenEventsWhere = (now: Date): Prisma.EventWhereInput => ({
  OR: [{ startTime: { gte: now } }, { endTime: { gte: now } }],
});

/** The events whose end (`getEventEndTime()`) is after the time */
export const getNotEndedEventsWhere = (now: Date): Prisma.EventWhereInput => ({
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

/**
 * All other events. Not `NOT` with the condition above: for an event without an
 * end, PostgreSQL then compares with NULL and leaves the event out.
 */
export const getEndedEventsWhere = (now: Date): Prisma.EventWhereInput => ({
  OR: [
    { endTime: { lte: now } },
    {
      endTime: null,
      startTime: {
        lte: new Date(now.getTime() - FALLBACK_EVENT_DURATION_MILLISECONDS),
      },
    },
  ],
});

/**
 * The visibility is not checked again: the ids come from queries which already
 * applied it
 */
export const findNewEventIds = async (
  prisma: ApplicationContext["prisma"],
  eventIds: readonly string[],
  unreadWhere: UnreadWhere,
  now: Date,
): Promise<string[]> => {
  if (eventIds.length <= 0) return [];

  const events = await prisma.event.findMany({
    where: {
      AND: [
        { id: { in: [...eventIds] } },
        getOpenEventsWhere(now),
        unreadWhere,
      ],
    },
    select: { id: true },
  });

  return events.map((event) => event.id);
};
