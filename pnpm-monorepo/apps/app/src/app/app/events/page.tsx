import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { EventFilters } from "@/modules/events/components/EventFilters";
import { EventsTile } from "@/modules/events/components/EventsTile";
import { AppId } from "@sam-monorepo/domain";

export default async function Page({ searchParams }: PageProps<"/app/events">) {
  await authorizeAppPage(AppId.Events, "/app/events");

  return (
    <SidebarLayout
      sidebar={<EventFilters />}
      childrenContainerClassName="@container/main"
    >
      <div className="@container/events max-w-100 @4xl/main:max-w-none @4xl/main:flex-1">
        <SuspenseWithErrorBoundaryTile>
          <EventsTile searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </div>
    </SidebarLayout>
  );
}
