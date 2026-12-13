import { ActivityFiltersSidebar } from "@/modules/activity/components/ActivityFiltersSidebar";
import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { EventActivityTable } from "@/modules/events/components/EventActivityTable";
import { getEventActivityFilterChoices } from "@/modules/events/queries/getEventActivityFilterChoices";
import { getEventById } from "@/modules/events/queries/getEventById";
import { EventSource } from "@sam-monorepo/database/client";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/events/[id]/activity">) => {
    const event = await getEventById((await props.params).id);
    if (!event) notFound();

    return {
      title: `Aktivität - ${event.name}`,
    };
  },
);

export default async function Page({
  params,
  searchParams,
}: PageProps<"/app/events/[id]/activity">) {
  await authorizeAppPage(AppId.Events, "/app/events/[id]/activity");

  const eventId = (await params).id;
  const event = await getEventById(eventId);
  if (!event) notFound();
  if (event.source !== EventSource.APP) notFound();

  const filterChoices = await getEventActivityFilterChoices(event.id);

  return (
    <SidebarLayout sidebar={<ActivityFiltersSidebar choices={filterChoices} />}>
      <SuspenseWithErrorBoundaryTile>
        <EventActivityTable event={event} searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
