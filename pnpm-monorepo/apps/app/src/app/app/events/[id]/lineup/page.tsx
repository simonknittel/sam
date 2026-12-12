import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { LineupTab } from "@/modules/events/components/LineupTab";
import { canCopyLineupPositions } from "@/modules/events/queries/canCopyLineupPositions";
import { getEventById } from "@/modules/events/queries/getEventById";
import { getEventPositions } from "@/modules/events/queries/getEventPositions";
import { getMyRequiredRoleIds } from "@/modules/events/queries/getMyRequiredRoleIds";
import { getMyShipsOfRequiredVariants } from "@/modules/events/queries/getMyShipsOfRequiredVariants";
import { getEventCitizens } from "@/modules/events/utils/getEventCitizens";
import { isAllowedToManagePositions } from "@/modules/events/utils/isAllowedToManagePositions";
import { isEventUpdatable } from "@/modules/events/utils/isEventUpdatable";
import { isLineupLiveStatusVisible } from "@/modules/events/utils/isLineupLiveStatusVisible";
import { isLineupVisible } from "@/modules/events/utils/isLineupVisible";
import {
  EMPTY_VARIANT_CATALOG,
  getVariantCatalog,
} from "@/modules/fleet/queries/getVariantCatalog";
import { AppId } from "@sam-monorepo/domain";
import { forbidden, notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/events/[id]/lineup">) => {
    const event = await getEventById((await props.params).id);
    if (!event) notFound();

    return {
      title: `Aufstellung - ${event.name}`,
    };
  },
);

export default async function Page({
  params,
}: PageProps<"/app/events/[id]/lineup">) {
  const authentication = await authorizeAppPage(
    AppId.Events,
    "/app/events/[id]",
  );
  if (!authentication.session.entity) forbidden();

  const eventId = (await params).id;
  const event = await getEventById(eventId);
  if (!event) notFound();
  if (!event.participationEnabled) notFound();

  const showActions = isEventUpdatable(event);
  const showManagePositions =
    (await isAllowedToManagePositions(event)) && showActions;

  if (!(await isLineupVisible(event))) forbidden();

  const [
    positions,
    variantCatalog,
    myShips,
    myRoleIds,
    allEventCitizens,
    showLiveStatus,
    canCopyPositions,
  ] = await Promise.all([
    getEventPositions(event.id),

    // Only the position forms use the catalog. It is large, thus a viewer
    // who cannot manage the positions does not get it.
    showManagePositions ? getVariantCatalog() : EMPTY_VARIANT_CATALOG,

    getMyShipsOfRequiredVariants(event.id),

    getMyRequiredRoleIds(event.id),

    getEventCitizens(event.id),

    isLineupLiveStatusVisible(),

    showManagePositions ? false : canCopyLineupPositions(),
  ]);

  return (
    <LineupTab
      eventId={event.id}
      eventSource={event.source}
      lineupEnabled={event.lineupEnabled}
      positions={positions}
      canManagePositions={showManagePositions}
      canCopyPositions={canCopyPositions}
      variantCatalog={variantCatalog}
      myShips={myShips}
      myRoleIds={myRoleIds}
      allEventCitizens={allEventCitizens}
      showActions={showActions}
      showLiveStatus={showLiveStatus}
    />
  );
}
