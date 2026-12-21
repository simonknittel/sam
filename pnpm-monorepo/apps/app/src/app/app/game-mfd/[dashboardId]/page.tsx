import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { DashboardViewLoader } from "@/modules/game-mfd/components/view/DashboardViewLoader";
import { getGameMfdDashboardById } from "@/modules/game-mfd/queries/getGameMfdDashboardById";
import { ProgramSwitch } from "@/modules/remote-control-program/components/ProgramSwitch";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

const PAGE_PATH = "/app/game-mfd/[dashboardId]";

export const generateMetadata = generateMetadataWithTryCatch(
  async ({ params }: PageProps<typeof PAGE_PATH>) => {
    const { dashboardId } = await params;
    const dashboard = await getGameMfdDashboardById(dashboardId);

    return dashboard ? { title: dashboard.name } : {};
  },
);

export default async function Page({ params }: PageProps<typeof PAGE_PATH>) {
  await authorizeAppPage(AppId.GameMfd, PAGE_PATH);

  const { dashboardId } = await params;

  return (
    <ProgramSwitch>
      <SuspenseWithErrorBoundaryTile className="h-[calc(100dvh-64px-48px)] lg:h-[calc(100dvh-112px)]">
        <Dashboard dashboardId={dashboardId} />
      </SuspenseWithErrorBoundaryTile>
    </ProgramSwitch>
  );
}

interface DashboardProps {
  readonly dashboardId: string;
}

const Dashboard = async ({ dashboardId }: DashboardProps) => {
  const { session } = await authorizeAppPage(AppId.GameMfd, PAGE_PATH);
  const dashboard = await getGameMfdDashboardById(dashboardId);
  if (!dashboard || !session.entity) notFound();

  return (
    <DashboardViewLoader
      dashboard={dashboard}
      ownCitizen={{ id: session.entity.id, handle: session.entity.handle }}
    />
  );
};
