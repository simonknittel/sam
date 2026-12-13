import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import Note from "@/modules/common/components/Note";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { OverviewTab } from "@/modules/events/components/OverviewTab";
import { getEventById } from "@/modules/events/queries/getEventById";
import { DISCORD_PUBLISH_FAILED_PARAM } from "@/modules/events/utils/eventConstraints";
import { isEventManager } from "@/modules/events/utils/isEventManager";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/events/[id]">) => {
    const event = await getEventById((await props.params).id);
    if (!event) notFound();

    return {
      title: `${event.name}`,
    };
  },
);

export default async function Page({
  params,
  searchParams,
}: PageProps<"/app/events/[id]">) {
  await authorizeAppPage(AppId.Events, "/app/events/[id]");

  const event = await getEventById((await params).id);
  if (!event) notFound();

  /**
   * The response of the create action has no room for a warning, thus the
   * action redirects here with this flag (see DISCORD_PUBLISH_FAILED_PARAM).
   */
  const hasPublishFailedFlag =
    (await searchParams)[DISCORD_PUBLISH_FAILED_PARAM] === "1";
  const publishFailed = hasPublishFailedFlag && (await isEventManager(event));

  return (
    <SuspenseWithErrorBoundaryTile>
      {publishFailed && (
        <Note
          type="warning"
          message="Das Event wurde erstellt, konnte aber nicht auf Discord veröffentlicht werden. Du kannst es in den Einstellungen erneut versuchen."
          className="mb-4 max-w-none!"
        />
      )}

      <OverviewTab event={event} searchParams={searchParams} />
    </SuspenseWithErrorBoundaryTile>
  );
}
