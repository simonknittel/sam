import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { Filters } from "@/modules/penalty-points/components/Filters";
import { PenaltyEntries } from "@/modules/penalty-points/components/PenaltyEntries";
import { AppId } from "@sam-monorepo/domain";

export default async function Page({
  searchParams,
}: PageProps<"/app/penalty-points">) {
  await authorizeAppPage(AppId.PenaltyPoints, "/app/penalty-points");

  return (
    <SidebarLayout sidebar={<Filters />}>
      <SuspenseWithErrorBoundaryTile>
        <PenaltyEntries searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
