import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { UploadsFilters } from "@/modules/uploads/components/UploadsFilters";
import { UploadsTable } from "@/modules/uploads/components/UploadsTable";
import { getUploadFilterChoices } from "@/modules/uploads/queries/getUploadFilterChoices";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Uploads",
};

/**
 * Deliberately no `authorizePage`: everyone may see their own uploads. The
 * `upload;manage` permission widens the scope inside the query instead of
 * gating the route (see getUploads).
 */
export default async function Page({
  searchParams,
}: PageProps<"/app/uploads">) {
  await authorizeAppPage(AppId.Uploads, "/app/uploads");

  const filterChoices = await getUploadFilterChoices();

  return (
    <SidebarLayout sidebar={<UploadsFilters choices={filterChoices} />}>
      <SuspenseWithErrorBoundaryTile>
        <UploadsTable searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
