import { ActivityFiltersSidebar } from "@/modules/activity/components/ActivityFiltersSidebar";
import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { SpynetActivityTable } from "@/modules/spynet/components/SpynetActivityTable";
import { getSpynetActivityFilterChoices } from "@/modules/spynet/queries/getSpynetActivityFilterChoices";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Aktivität",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/spynet/activity">) {
  const authentication = await authorizeAppPage(
    AppId.Spynet,
    "/app/spynet/activity",
  );
  await authentication.authorizePage("spynetActivity", "read");

  const filterChoices = await getSpynetActivityFilterChoices();

  return (
    <MaxWidthContent>
      <SidebarLayout
        sidebar={<ActivityFiltersSidebar choices={filterChoices} />}
      >
        <SuspenseWithErrorBoundaryTile>
          <SpynetActivityTable searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </SidebarLayout>
    </MaxWidthContent>
  );
}
