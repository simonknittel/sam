import type { Prisma } from "@sam-monorepo/database/client";
import {
  CalendarEntryType,
  getLocalDate,
  ORGANIZATION_TIMEZONE,
} from "@sam-monorepo/domain";
import { findEventCardRows } from "../events/listEvents.js";
import { getNotEndedEventsWhere } from "../events/openEvents.js";
import type {
  CalendarEntryCollector,
  EventCalendarEntry,
} from "./calendarEntry.js";

export const eventEntryCollector: CalendarEntryCollector<EventCalendarEntry> = {
  canRead: (actor) => actor.authorize("event", "read"),
  collect: async (context, actor, { from, until, includeRunningEvents }) => {
    const startsInRangeWhere: Prisma.EventWhereInput = {
      startTime: { gte: from, lt: until },
    };
    const runningWhere: Prisma.EventWhereInput = {
      AND: [{ startTime: { lt: from } }, getNotEndedEventsWhere(context.now())],
    };

    const { events, cancelledParticipationEventIds, newEventIds } =
      await findEventCardRows(
        context,
        actor,
        includeRunningEvents
          ? { OR: [startsInRangeWhere, runningWhere] }
          : startsInRangeWhere,
      );
    const cancelledEventIds = new Set(cancelledParticipationEventIds);

    return events.map((event) => ({
      type: CalendarEntryType.Event,
      key: `event:${event.id}`,
      date: getLocalDate(event.startTime, ORGANIZATION_TIMEZONE),
      time: event.startTime,
      href: `/app/events/${event.id}`,
      event,
      isNew: newEventIds.has(event.id),
      hasCancelledParticipation: cancelledEventIds.has(event.id),
    }));
  },
};
