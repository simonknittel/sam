import { ActivityFiltersSidebar } from "@/modules/activity/components/ActivityFiltersSidebar";
import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { SpynetActivityTable } from "@/modules/spynet/components/SpynetActivityTable";
import { getSpynetActivityActors } from "@/modules/spynet/queries/getSpynetActivityActors";
import { SPYNET_ACTIVITY_TYPE_CHOICES } from "@/modules/spynet/utils/spynetActivityTypeChoices";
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

  const actors = await getSpynetActivityActors();

  return (
    <MaxWidthContent>
      <SidebarLayout
        sidebar={
          <ActivityFiltersSidebar
            typeChoices={SPYNET_ACTIVITY_TYPE_CHOICES}
            actors={actors}
          />
        }
      >
        <SuspenseWithErrorBoundaryTile>
          <SpynetActivityTable searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </SidebarLayout>
    </MaxWidthContent>
  );
}
