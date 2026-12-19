import { Tile } from "@/modules/common/components/Tile";
import { GameMfdDashboardRelation } from "@sam-monorepo/application";
import { getGameMfdDashboards } from "../../queries/getGameMfdDashboards";
import { CreateDashboardForm } from "../create/CreateDashboardForm";
import { DashboardTable } from "./DashboardTable";

export const DashboardList = async () => {
  const dashboards = await getGameMfdDashboards();
  const getDashboards = (relation: GameMfdDashboardRelation) =>
    dashboards.filter((dashboard) => dashboard.relation === relation);

  const ownDashboards = getDashboards(GameMfdDashboardRelation.Own);
  const sharedDashboards = getDashboards(GameMfdDashboardRelation.Shared);
  const managedDashboards = getDashboards(GameMfdDashboardRelation.Managed);

  return (
    <div className="flex flex-col gap-4">
      {ownDashboards.length > 0 ? (
        <DashboardTable
          heading="Meine Dashboards"
          dashboards={ownDashboards}
          showsCreateButton
          showsSharing
        />
      ) : (
        <Tile heading="Dein erstes Dashboard">
          <CreateDashboardForm />
        </Tile>
      )}

      {sharedDashboards.length > 0 && (
        <DashboardTable
          heading="Mit dir geteilt"
          dashboards={sharedDashboards}
          showsOwner
        />
      )}

      {managedDashboards.length > 0 && (
        <DashboardTable
          heading="Weitere Dashboards"
          dashboards={managedDashboards}
          showsOwner
          showsSharing
        />
      )}
    </div>
  );
};
