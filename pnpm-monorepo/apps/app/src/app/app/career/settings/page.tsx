import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { FlowsFilters } from "@/modules/career/components/FlowsFilters";
import { FlowsTable } from "@/modules/career/components/FlowsTable";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Einstellungen",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/career/settings">) {
  const authentication = await authorizeAppPage(
    AppId.Career,
    "/app/career/settings",
  );
  await authentication.authorizePage("career", "manage");

  return (
    <SidebarLayout sidebar={<FlowsFilters />}>
      <SuspenseWithErrorBoundaryTile>
        <FlowsTable searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
