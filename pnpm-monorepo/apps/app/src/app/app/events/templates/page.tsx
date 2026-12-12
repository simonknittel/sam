import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { EventTemplatesFilters } from "@/modules/event-templates/components/EventTemplatesFilters";
import { EventTemplatesTable } from "@/modules/event-templates/components/EventTemplatesTable";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Vorlagen",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/events/templates">) {
  await authorizeAppPage(AppId.Events, "/app/events/templates");

  return (
    <SidebarLayout sidebar={<EventTemplatesFilters />}>
      <SuspenseWithErrorBoundaryTile>
        <EventTemplatesTable searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
