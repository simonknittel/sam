import { ActivityTable } from "@/modules/activity/components/ActivityTable";
import {
  ACTIVITY_PAGE_SIZE,
  ActivityColumn,
  type ActivitySource,
} from "@/modules/activity/utils/activityEntry";
import {
  activityListFilters,
  getActivityFilters,
  type ActivityFilters,
} from "@/modules/activity/utils/activityListFilters";
import {
  createOrganizationCreatedSource,
  createOrganizationMembershipSource,
  createOrganizationRenamedSource,
} from "@/modules/organizations/activity/organizationActivitySources";
import { OrganizationActivitySourceKey } from "@/modules/organizations/activity/organizationActivityTypes";
import {
  createRoleAssignmentLevelSource,
  createRoleAssignmentSource,
} from "@/modules/roles/activity/roleActivitySources";
import { RoleActivitySourceKey } from "@/modules/roles/activity/roleActivityTypes";
import { paginateMergedSources } from "@sam-monorepo/domain";
import type { SearchParams } from "nuqs/server";
import { getSpynetActivityFilterChoices } from "../queries/getSpynetActivityFilterChoices";

/**
 * Only the sources the type filter asks for are queried at all — filtering to
 * roles must not cost three organization queries.
 */
const buildSources = (filters: ActivityFilters) => {
  const isSelected = (type: string) =>
    !filters.types || filters.types.includes(type);

  const sources: ActivitySource[] = [];

  if (isSelected(OrganizationActivitySourceKey.Created))
    sources.push(
      createOrganizationCreatedSource({ withTarget: true, filters }),
    );

  if (isSelected(OrganizationActivitySourceKey.Renamed))
    sources.push(
      createOrganizationRenamedSource({ withTarget: true, filters }),
    );

  if (isSelected(OrganizationActivitySourceKey.Membership))
    sources.push(
      createOrganizationMembershipSource({ withTarget: true, filters }),
    );

  if (isSelected(RoleActivitySourceKey.Assignment))
    sources.push(createRoleAssignmentSource({ withTarget: true, filters }));

  if (isSelected(RoleActivitySourceKey.AssignmentLevel))
    sources.push(
      createRoleAssignmentLevelSource({ withTarget: true, filters }),
    );

  return sources;
};

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const SpynetActivityTable = async ({
  className,
  searchParams,
}: Props) => {
  const searchParameters = await activityListFilters.load(
    searchParams,
    await getSpynetActivityFilterChoices(),
  );
  const filters = getActivityFilters(searchParameters);

  const { entries, nextCursor, prevCursor } = await paginateMergedSources({
    sources: buildSources(filters),
    pageSize: ACTIVITY_PAGE_SIZE,
    cursor: searchParameters.cursor,
    direction: searchParameters.direction,
  });

  return (
    <ActivityTable
      className={className}
      entries={entries}
      columns={[
        ActivityColumn.Target,
        ActivityColumn.Type,
        ActivityColumn.Actor,
      ]}
      emptyMessage="Keine Aktivität vorhanden."
      activeFilters={activityListFilters.getActiveFilters(searchParameters)}
      nextCursor={nextCursor}
      prevCursor={prevCursor}
    />
  );
};
