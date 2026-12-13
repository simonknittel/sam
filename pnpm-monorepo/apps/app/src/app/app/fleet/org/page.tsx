import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { FleetFilters } from "@/modules/fleet/components/FleetFilters";
import { FleetGuide } from "@/modules/fleet/components/FleetGuide";
import { OrgFleetTile } from "@/modules/fleet/components/OrgFleetTile";
import { getOrgFleetFilterChoices } from "@/modules/fleet/queries/getFleetFilterChoices";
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

  const filterChoices = await getOrgFleetFilterChoices();

  return (
    <>
      <FleetGuide className="mb-4" />

      <SidebarLayout
        sidebar={
          <FleetFilters
            fields={orgFleetFilters.fields}
            choices={filterChoices}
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
