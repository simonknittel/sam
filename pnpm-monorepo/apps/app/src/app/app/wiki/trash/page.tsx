import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { WikiTrashFilters } from "@/modules/wiki/components/WikiTrashFilters";
import { WikiTrashTable } from "@/modules/wiki/components/WikiTrashTable";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Papierkorb",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/wiki/trash">) {
  await authorizeAppPage(AppId.Wiki, "/app/wiki/trash");

  return (
    <SidebarLayout sidebar={<WikiTrashFilters />}>
      <SuspenseWithErrorBoundaryTile>
        <WikiTrashTable searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
