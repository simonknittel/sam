import { ActivityFiltersSidebar } from "@/modules/activity/components/ActivityFiltersSidebar";
import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { EVENT_ACTIVITY_TYPE_CHOICES } from "@/modules/events/activity/eventActivityTypes";
import { EventActivityTable } from "@/modules/events/components/EventActivityTable";
import { getEventActivityActors } from "@/modules/events/queries/getEventActivityActors";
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

  const actors = await getEventActivityActors(event.id);

  return (
    <SidebarLayout
      sidebar={
        <ActivityFiltersSidebar
          typeChoices={EVENT_ACTIVITY_TYPE_CHOICES}
          actors={actors}
        />
      }
    >
      <SuspenseWithErrorBoundaryTile>
        <EventActivityTable event={event} searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
