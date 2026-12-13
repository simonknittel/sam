import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { PenaltyEntries } from "@/modules/penalty-points/components/PenaltyEntries";
import { penaltyEntryListFilters } from "@/modules/penalty-points/utils/penaltyEntryListFilters";
import { AppId } from "@sam-monorepo/domain";

export default async function Page({
  searchParams,
}: PageProps<"/app/penalty-points">) {
  await authorizeAppPage(AppId.PenaltyPoints, "/app/penalty-points");

  return (
    <SidebarLayout
      sidebar={<RadioFilter filter={penaltyEntryListFilters.fields.status} />}
    >
      <SuspenseWithErrorBoundaryTile>
        <PenaltyEntries searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
