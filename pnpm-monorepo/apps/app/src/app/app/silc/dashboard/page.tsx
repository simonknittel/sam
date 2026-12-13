import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { SilcBalancesTable } from "@/modules/silc/components/SilcBalancesTable";
import { SilcStatistics } from "@/modules/silc/components/SilcStatistics";
import { silcBalanceFilters } from "@/modules/silc/utils/silcListFilters";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";
import { FaSortAmountDown } from "react-icons/fa";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function Page({
  searchParams,
}: PageProps<"/app/silc/dashboard">) {
  const authentication = await authorizeAppPage(
    AppId.Silc,
    "/app/silc/dashboard",
  );
  await authentication.authorizePage("silcBalanceOfOtherCitizen", "read");

  return (
    <SidebarLayout
      sidebar={
        <SingleSelectComboboxFilter filter={silcBalanceFilters.fields.sort} />
      }
      mobileToggleLabel="Sortierung"
      mobileToggleIcon={<FaSortAmountDown />}
    >
      <div className="flex flex-col gap-0.5">
        <SuspenseWithErrorBoundaryTile>
          <SilcStatistics />
        </SuspenseWithErrorBoundaryTile>

        <SuspenseWithErrorBoundaryTile>
          <SilcBalancesTable searchParams={searchParams} />
        </SuspenseWithErrorBoundaryTile>
      </div>
    </SidebarLayout>
  );
}
