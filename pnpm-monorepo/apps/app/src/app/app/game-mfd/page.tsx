import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { LastDashboardRedirect } from "@/modules/game-mfd/components/list/LastDashboardRedirect";
import { getGameMfdDashboards } from "@/modules/game-mfd/queries/getGameMfdDashboards";
import { ProgramSwitch } from "@/modules/remote-control-program/components/ProgramSwitch";
import { AppId } from "@sam-monorepo/domain";

export default async function Page() {
  await authorizeAppPage(AppId.GameMfd, "/app/game-mfd");

  return (
    <MaxWidthContent>
      <SuspenseWithErrorBoundaryTile>
        <ProgramSwitch>
          <LastDashboard />
        </ProgramSwitch>
      </SuspenseWithErrorBoundaryTile>
    </MaxWidthContent>
  );
}

const LastDashboard = async () => {
  const dashboards = await getGameMfdDashboards();

  return (
    <LastDashboardRedirect dashboardIds={dashboards.map(({ id }) => id)} />
  );
};
