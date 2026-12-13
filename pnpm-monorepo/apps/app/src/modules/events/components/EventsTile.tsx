import { CursorPaginationControls } from "@/modules/common/CursorPagination/CursorPaginationControls";
import { EmptyState } from "@/modules/common/components/EmptyState";
import { Tile } from "@/modules/common/components/Tile";
import clsx from "clsx";
import { type SearchParams } from "nuqs/server";
import { getEvents } from "../queries/getEvents";
import { eventListFilters } from "../utils/eventListFilters";
import { Event } from "./Event";

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const EventsTile = async ({ className, searchParams }: Props) => {
  const filters = await eventListFilters.load(searchParams);
  const { status, participating, type, cursor, direction } = filters;

  const {
    events,
    cancelledParticipationEventIds,
    newEventIds,
    nextCursor,
    prevCursor,
  } = await getEvents(status, participating, type, cursor, direction);

  if (events.length <= 0)
    return (
      <Tile className={className}>
        <EmptyState
          activeFilters={eventListFilters.getActiveFilters(filters)}
          filteredMessage="Keine Events für diese Filter."
        >
          Keine Events gefunden
        </EmptyState>
      </Tile>
    );

  return (
    <section className={clsx("flex flex-col gap-px", className)}>
      {events.map((event, index) => (
        <Event
          key={event.id}
          event={event}
          index={index}
          hasCancelledParticipation={cancelledParticipationEventIds.includes(
            event.id,
          )}
          isNew={newEventIds.has(event.id)}
        />
      ))}

      <CursorPaginationControls
        nextCursor={nextCursor}
        prevCursor={prevCursor}
        className="mt-4"
      />
    </section>
  );
};
