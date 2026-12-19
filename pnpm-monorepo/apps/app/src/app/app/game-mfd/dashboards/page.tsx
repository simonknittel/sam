import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { GameMfdGuide } from "@/modules/game-mfd/components/GameMfdGuide";
import { DashboardList } from "@/modules/game-mfd/components/list/DashboardList";
import { ProgramSwitch } from "@/modules/remote-control-program/components/ProgramSwitch";
import { AppId } from "@sam-monorepo/domain";

export default async function Page() {
  await authorizeAppPage(AppId.GameMfd, "/app/game-mfd/dashboards");

  return (
    <MaxWidthContent>
      {/* Outside of the error boundary, thus it also shows while the list fails */}
      <GameMfdGuide className="mb-4" />

      <SuspenseWithErrorBoundaryTile>
        <ProgramSwitch>
          <DashboardList />
        </ProgramSwitch>
      </SuspenseWithErrorBoundaryTile>
    </MaxWidthContent>
  );
}
