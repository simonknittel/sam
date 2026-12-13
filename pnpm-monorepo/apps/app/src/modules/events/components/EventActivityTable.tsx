import { ActivityTable } from "@/modules/activity/components/ActivityTable";
import {
  ACTIVITY_PAGE_SIZE,
  ActivityColumn,
  type ActivitySource,
} from "@/modules/activity/utils/activityEntry";
import {
  activityListFilters,
  getActivityFilters,
} from "@/modules/activity/utils/activityListFilters";
import type { EventDetails } from "@sam-monorepo/application";
import { EventActivityType } from "@sam-monorepo/database/client";
import { paginateMergedSources } from "@sam-monorepo/domain";
import type { SearchParams } from "nuqs/server";
import {
  createEventActivitySource,
  createEventScheduleSource,
} from "../activity/eventActivitySources";
import { EventActivitySourceKey } from "../activity/eventActivityTypes";
import { getEventActivityFilterChoices } from "../queries/getEventActivityFilterChoices";

interface Props {
  readonly className?: string;
  readonly event: Pick<EventDetails, "id" | "startTime" | "endTime">;
  readonly searchParams: Promise<SearchParams>;
}

export const EventActivityTable = async ({
  className,
  event,
  searchParams,
}: Props) => {
  const searchParameters = await activityListFilters.load(
    searchParams,
    await getEventActivityFilterChoices(event.id),
  );
  const filters = getActivityFilters(searchParameters);

  const selectsStoredTypes =
    !filters.types ||
    filters.types.some((type) =>
      Object.values(EventActivityType).includes(type as EventActivityType),
    );
  const selectsSchedule =
    !filters.types || filters.types.includes(EventActivitySourceKey.Schedule);

  const sources: ActivitySource[] = [
    ...(selectsStoredTypes
      ? [createEventActivitySource({ eventId: event.id, filters })]
      : []),
    ...(selectsSchedule ? [createEventScheduleSource({ event, filters })] : []),
  ];

  const { entries, nextCursor, prevCursor } = await paginateMergedSources({
    sources,
    pageSize: ACTIVITY_PAGE_SIZE,
    cursor: searchParameters.cursor,
    direction: searchParameters.direction,
  });

  return (
    <ActivityTable
      className={className}
      heading="Aktivität"
      entries={entries}
      columns={[ActivityColumn.Actor, ActivityColumn.Target]}
      emptyMessage="Bisher gibt es keine Aktivität."
      activeFilters={activityListFilters.getActiveFilters(searchParameters)}
      nextCursor={nextCursor}
      prevCursor={prevCursor}
    />
  );
};
