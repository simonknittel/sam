import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { RoleTagsTable } from "@/modules/roles/components/tags/RoleTagsTable";
import { roleTagListFilters } from "@/modules/roles/utils/roleListFilters";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Tags",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/iam/tags">) {
  const authentication = await authorizeAppPage(AppId.Iam, "/app/iam/tags");
  await authentication.authorizePage("role", "manage");

  return (
    <MaxWidthContent>
      <SidebarLayout
        sidebar={<TextSearchFilter filter={roleTagListFilters.fields.q} />}
      >
        <SuspenseWithErrorBoundaryTile>
          <RoleTagsTable searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </SidebarLayout>
    </MaxWidthContent>
  );
}
