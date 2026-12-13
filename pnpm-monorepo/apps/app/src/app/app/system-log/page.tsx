import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SystemLogFilters } from "@/modules/audit/components/SystemLogFilters";
import { SystemLogTable } from "@/modules/audit/components/SystemLogTable";
import { getSystemLogFilterChoices } from "@/modules/audit/queries/getSystemLogFilterChoices";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "System Log",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/system-log">) {
  await authorizeAppPage(AppId.SystemLog, "/app/system-log");

  const filterChoices = await getSystemLogFilterChoices();

  return (
    <SidebarLayout sidebar={<SystemLogFilters choices={filterChoices} />}>
      <SuspenseWithErrorBoundaryTile>
        <SystemLogTable searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
