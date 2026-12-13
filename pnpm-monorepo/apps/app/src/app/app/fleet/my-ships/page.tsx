import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { FleetFilters } from "@/modules/fleet/components/FleetFilters";
import { FleetGuide } from "@/modules/fleet/components/FleetGuide";
import { MyFleetTile } from "@/modules/fleet/components/MyFleetTile";
import { getManufacturers } from "@/modules/fleet/queries/getManufacturers";
import { getMyFleetVariantTags } from "@/modules/fleet/queries/getMyFleetVariantTags";
import { shipListFilters } from "@/modules/fleet/utils/fleetListFilters";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Meine Schiffe",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/fleet/my-ships">) {
  const authentication = await authorizeAppPage(
    AppId.Fleet,
    "/app/fleet/my-ships",
  );
  await authentication.authorizePage("ship", "manage");

  const [variantTags, manufacturers] = await Promise.all([
    getMyFleetVariantTags(),
    getManufacturers(),
  ]);

  return (
    <>
      <FleetGuide className="mb-4" />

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
          <MyFleetTile searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </SidebarLayout>
    </>
  );
}
