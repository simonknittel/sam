import { CursorPaginationControls } from "@/modules/common/CursorPagination/CursorPaginationControls";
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
  const { status, participating, type, cursor, direction } =
    await eventListFilters.load(searchParams);

  const {
    events,
    cancelledParticipationEventIds,
    newEventIds,
    nextCursor,
    prevCursor,
  } = await getEvents(status, participating, type, cursor, direction);

  if (events.length <= 0)
    return (
      <section className={clsx(className)}>
        <div className="flex flex-col items-center gap-4 rounded-primary bg-neutral-800/50 p-4">
          <p>Keine Events gefunden</p>
        </div>
      </section>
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
