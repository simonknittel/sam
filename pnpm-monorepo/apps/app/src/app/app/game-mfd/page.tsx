import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { Link } from "@/modules/common/components/Link";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { getGameMfdDashboards } from "@/modules/game-mfd/queries/getGameMfdDashboards";
import { getGameMfdDashboardPath } from "@/modules/game-mfd/utils/gameMfdPaths";
import { AppId } from "@sam-monorepo/domain";

export default async function Page() {
  await authorizeAppPage(AppId.GameMfd, "/app/game-mfd");

  return (
    <MaxWidthContent>
      <SuspenseWithErrorBoundaryTile>
        <DashboardList />
      </SuspenseWithErrorBoundaryTile>
    </MaxWidthContent>
  );
}

const DashboardList = async () => {
  const dashboards = await getGameMfdDashboards();

  return (
    <ul>
      {dashboards.map(({ id, name }) => (
        <li key={id}>
          <Link href={getGameMfdDashboardPath(id)}>{name}</Link>
        </li>
      ))}
    </ul>
  );
};
