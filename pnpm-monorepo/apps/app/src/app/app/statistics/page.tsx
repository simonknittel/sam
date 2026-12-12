import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { StatisticsDashboard } from "@/modules/statistics/components/StatisticsDashboard";
import { resolveStatisticsDashboard } from "@/modules/statistics/utils/resolveStatisticsDashboard";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Statistiken",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Statistics,
    "/app/statistics",
  );

  return (
    <StatisticsDashboard
      dashboard={await resolveStatisticsDashboard(authentication.session)}
    />
  );
}
