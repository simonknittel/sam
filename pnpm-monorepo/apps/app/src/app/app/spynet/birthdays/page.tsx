import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { UpcomingBirthdaysTile } from "@/modules/citizen/components/UpcomingBirthdaysTile";
import { birthdayListFilters } from "@/modules/citizen/utils/birthdayListFilters";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Geburtstage",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/spynet/birthdays">) {
  const authentication = await authorizeAppPage(
    AppId.Spynet,
    "/app/spynet/birthdays",
  );
  await authentication.authorizePage("citizen", "read");

  return (
    <MaxWidthContent>
      <SidebarLayout
        sidebar={<TextSearchFilter filter={birthdayListFilters.fields.q} />}
      >
        <SuspenseWithErrorBoundaryTile>
          <UpcomingBirthdaysTile searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </SidebarLayout>
    </MaxWidthContent>
  );
}
