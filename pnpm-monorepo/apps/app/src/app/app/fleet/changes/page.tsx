import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { ShipChangesTile } from "@/modules/fleet/components/ShipChangesTile";
import { shipChangeListFilters } from "@/modules/fleet/utils/shipChangeListFilters";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Änderungen",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/fleet/changes">) {
  const authentication = await authorizeAppPage(
    AppId.Fleet,
    "/app/fleet/changes",
  );
  await authentication.authorizePage("otherShips", "read");

  return (
    <SidebarLayout
      sidebar={<RadioFilter filter={shipChangeListFilters.fields.changeType} />}
    >
      <SuspenseWithErrorBoundaryTile>
        <ShipChangesTile searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
