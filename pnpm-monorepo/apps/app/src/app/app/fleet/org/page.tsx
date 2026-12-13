import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { FleetFilters } from "@/modules/fleet/components/FleetFilters";
import { FleetGuide } from "@/modules/fleet/components/FleetGuide";
import { OrgFleetTile } from "@/modules/fleet/components/OrgFleetTile";
import { getManufacturers } from "@/modules/fleet/queries/getManufacturers";
import { getOrgFleetVariantTags } from "@/modules/fleet/queries/getOrgFleetVariantTags";
import { orgFleetFilters } from "@/modules/fleet/utils/fleetListFilters";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Organisation",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/fleet/org">) {
  const authentication = await authorizeAppPage(AppId.Fleet, "/app/fleet/org");
  await authentication.authorizePage("orgFleet", "read");

  const [variantTags, manufacturers] = await Promise.all([
    getOrgFleetVariantTags(),
    getManufacturers(),
  ]);

  return (
    <>
      <FleetGuide className="mb-4" />

      <SidebarLayout
        sidebar={
          <FleetFilters
            fields={orgFleetFilters.fields}
            variantTags={variantTags}
            manufacturers={manufacturers}
          />
        }
      >
        <SuspenseWithErrorBoundaryTile>
          <OrgFleetTile searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </SidebarLayout>
    </>
  );
}
