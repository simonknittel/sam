import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { UsersFilters } from "@/modules/users/components/UsersFilters";
import { UsersTile } from "@/modules/users/components/UsersTile";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Benutzer",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/iam/users">) {
  const authentication = await authorizeAppPage(AppId.Iam, "/app/iam/users");
  await authentication.authorizePage("user", "read");
  const canSearchTeamspeakId = await authentication.authorize(
    "teamspeak-id",
    "read",
  );

  return (
    <MaxWidthContent>
      <SidebarLayout
        sidebar={<UsersFilters canSearchTeamspeakId={canSearchTeamspeakId} />}
      >
        <SuspenseWithErrorBoundaryTile>
          <UsersTile searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </SidebarLayout>
    </MaxWidthContent>
  );
}
