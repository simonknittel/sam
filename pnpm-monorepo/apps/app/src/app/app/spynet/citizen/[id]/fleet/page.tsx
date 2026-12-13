import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { getCitizenById } from "@/modules/citizen/queries/getCitizenById";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { CitizenFleetTile } from "@/modules/fleet/components/CitizenFleetTile";
import { FleetFilters } from "@/modules/fleet/components/FleetFilters";
import { getCitizenFleetFilterChoices } from "@/modules/fleet/queries/getFleetFilterChoices";
import { shipListFilters } from "@/modules/fleet/utils/fleetListFilters";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Flotte",
};

export default async function Page({
  params,
  searchParams,
}: PageProps<"/app/spynet/citizen/[id]/fleet">) {
  const authentication = await authorizeAppPage(
    AppId.Spynet,
    "/app/spynet/citizen/[id]/fleet",
  );
  await authentication.authorizePage("otherShips", "read");

  const citizenId = (await params).id;
  const citizen = await getCitizenById(citizenId);
  if (!citizen) notFound();

  const filterChoices = await getCitizenFleetFilterChoices(citizenId);

  return (
    <SidebarLayout
      sidebar={
        <FleetFilters fields={shipListFilters.fields} choices={filterChoices} />
      }
    >
      <SuspenseWithErrorBoundaryTile>
        <CitizenFleetTile citizenId={citizenId} searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
