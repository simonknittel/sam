import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { ManualNotificationsFilters } from "@/modules/manual-notifications/components/ManualNotificationsFilters";
import { ManualNotificationsTable } from "@/modules/manual-notifications/components/ManualNotificationsTable";
import { AppId } from "@sam-monorepo/domain";
export default async function Page({
  searchParams,
}: PageProps<"/app/manual-notifications">) {
  await authorizeAppPage(
    AppId.ManualNotifications,
    "/app/manual-notifications",
  );

  return (
    <SidebarLayout sidebar={<ManualNotificationsFilters />}>
      <SuspenseWithErrorBoundaryTile>
        <ManualNotificationsTable searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
