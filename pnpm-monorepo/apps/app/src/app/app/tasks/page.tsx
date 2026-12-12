import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { Filters } from "@/modules/tasks/components/Filters";
import { TasksGuide } from "@/modules/tasks/components/TasksGuide";
import { TasksTile } from "@/modules/tasks/components/TasksTile";
import { getLegacyTaskListHref } from "@/modules/tasks/utils/getLegacyTaskListHref";
import { AppId } from "@sam-monorepo/domain";
import { redirect } from "next/navigation";

export default async function Page({ searchParams }: PageProps<"/app/tasks">) {
  await authorizeAppPage(AppId.Tasks, "/app/tasks");

  const legacyHref = getLegacyTaskListHref(await searchParams);
  if (legacyHref) redirect(legacyHref);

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
