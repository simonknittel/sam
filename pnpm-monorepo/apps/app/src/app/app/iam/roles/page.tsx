import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { RolesFilters } from "@/modules/roles/components/RolesFilters";
import { RolesTable } from "@/modules/roles/components/RolesTable";
import { getManagedRoleTags } from "@/modules/roles/queries/getRoleTags";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Rollen",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/iam/roles">) {
  const authentication = await authorizeAppPage(AppId.Iam, "/app/iam/roles");
  await authentication.authorizePage("role", "manage");

  const tags = await getManagedRoleTags();

  return (
    <MaxWidthContent>
      <SidebarLayout
        sidebar={
          <RolesFilters
            tags={tags.map((tag) => ({ id: tag.id, name: tag.name }))}
          />
        }
      >
        <SuspenseWithErrorBoundaryTile>
          <RolesTable searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </SidebarLayout>
    </MaxWidthContent>
  );
}
