import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { Tile } from "@/modules/common/components/Tile";
import { AnalyticsCheckboxLoader } from "@/modules/settings/components/AnalyticsCheckboxLoader";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";
import { forbidden } from "next/navigation";

export const metadata: Metadata = {
  title: "Analytics",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Account,
    "/app/account/analytics",
  );
  if (!(await authentication.authorizePage("analytics", "manage"))) forbidden();

  return (
    <div className="flex flex-col gap-2">
      <Tile heading="Disable analytics">
        <p className="mb-4">Disables analytics for this browser.</p>

        <AnalyticsCheckboxLoader />
      </Tile>
    </div>
  );
}
