import { ActivityTable } from "@/modules/activity/components/ActivityTable";
import {
  ACTIVITY_PAGE_SIZE,
  ActivityColumn,
} from "@/modules/activity/utils/activityEntry";
import { createCursorPaginationLoader } from "@/modules/common/CursorPagination/createCursorPaginationLoader";
import { createOrganizationMembershipSource } from "@/modules/organizations/activity/organizationActivitySources";
import type { Citizen } from "@sam-monorepo/database/client";
import { paginateMergedSources } from "@sam-monorepo/domain";
import type { SearchParams } from "nuqs/server";

const loadSearchParams = createCursorPaginationLoader({});

interface Props {
  readonly className?: string;
  readonly id: Citizen["id"];
  readonly searchParams: Promise<SearchParams>;
}

export const OrganizationMembershipHistory = async ({
  className,
  id,
  searchParams,
}: Props) => {
  const { cursor, direction } = await loadSearchParams(searchParams);

  const { entries, nextCursor, prevCursor } = await paginateMergedSources({
    sources: [createOrganizationMembershipSource({ citizenId: id })],
    pageSize: ACTIVITY_PAGE_SIZE,
    cursor,
    direction,
  });

  return (
    <ActivityTable
      className={className}
      heading="Verlauf"
      entries={entries}
      columns={[ActivityColumn.Actor]}
      emptyMessage="Noch keine Aktivität."
      nextCursor={nextCursor}
      prevCursor={prevCursor}
    />
  );
};
