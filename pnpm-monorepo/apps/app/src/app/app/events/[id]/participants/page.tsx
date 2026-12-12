import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { ParticipantsTab } from "@/modules/events/components/ParticipantsTab";
import { getEventById } from "@/modules/events/queries/getEventById";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/events/[id]/participants">) => {
    const event = await getEventById((await props.params).id);
    if (!event) notFound();

    return {
      title: `Teilnehmer - ${event.name}`,
    };
  },
);

export default async function Page({
  params,
  searchParams,
}: PageProps<"/app/events/[id]/participants">) {
  await authorizeAppPage(AppId.Events, "/app/events/[id]");

  const eventId = (await params).id;
  const event = await getEventById(eventId);
  if (!event) notFound();
  if (!event.participationEnabled) notFound();

  return (
    <SuspenseWithErrorBoundaryTile>
      <ParticipantsTab event={event} searchParams={searchParams} />
    </SuspenseWithErrorBoundaryTile>
  );
}
