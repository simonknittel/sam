import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { Filters } from "@/modules/tasks/components/Filters";
import { TasksGuide } from "@/modules/tasks/components/TasksGuide";
import { TasksTile } from "@/modules/tasks/components/TasksTile";
import { AppId } from "@sam-monorepo/domain";

export default async function Page({ searchParams }: PageProps<"/app/tasks">) {
  await authorizeAppPage(AppId.Tasks, "/app/tasks");

  return (
    <>
      <TasksGuide className="mb-4" />

      <SidebarLayout sidebar={<Filters />}>
        <SuspenseWithErrorBoundaryTile>
          <TasksTile searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </SidebarLayout>
    </>
  );
}
