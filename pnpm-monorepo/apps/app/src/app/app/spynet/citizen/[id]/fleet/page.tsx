import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { getCitizenById } from "@/modules/citizen/queries/getCitizenById";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { CitizenFleetTile } from "@/modules/fleet/components/CitizenFleetTile";
import { FleetFilters } from "@/modules/fleet/components/FleetFilters";
import { getCitizenFleetVariantTags } from "@/modules/fleet/queries/getCitizenFleetVariantTags";
import { getManufacturers } from "@/modules/fleet/queries/getManufacturers";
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

  const [variantTags, manufacturers] = await Promise.all([
    getCitizenFleetVariantTags(citizenId),
    getManufacturers(),
  ]);

  return (
    <SidebarLayout
      sidebar={
        <FleetFilters
          fields={shipListFilters.fields}
          variantTags={variantTags}
          manufacturers={manufacturers}
        />
      }
    >
      <SuspenseWithErrorBoundaryTile>
        <CitizenFleetTile citizenId={citizenId} searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
