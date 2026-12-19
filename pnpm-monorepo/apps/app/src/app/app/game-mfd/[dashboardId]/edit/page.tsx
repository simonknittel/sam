import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { DashboardEditorLoader } from "@/modules/game-mfd/components/editor/DashboardEditorLoader";
import { getGameMfdDashboardById } from "@/modules/game-mfd/queries/getGameMfdDashboardById";
import { ProgramSwitch } from "@/modules/remote-control-program/components/ProgramSwitch";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

const PAGE_PATH = "/app/game-mfd/[dashboardId]/edit";

export const generateMetadata = generateMetadataWithTryCatch(
  async ({ params }: PageProps<typeof PAGE_PATH>) => {
    const { dashboardId } = await params;
    const dashboard = await getGameMfdDashboardById(dashboardId);

    return dashboard ? { title: `${dashboard.name} bearbeiten` } : {};
  },
);

export default async function Page({ params }: PageProps<typeof PAGE_PATH>) {
  await authorizeAppPage(AppId.GameMfd, PAGE_PATH);

  const { dashboardId } = await params;

  return (
    <SuspenseWithErrorBoundaryTile className="lg:h-[calc(100dvh-112px)]">
      <ProgramSwitch>
        <Editor dashboardId={dashboardId} />
      </ProgramSwitch>
    </SuspenseWithErrorBoundaryTile>
  );
}

interface EditorProps {
  readonly dashboardId: string;
}

const Editor = async ({ dashboardId }: EditorProps) => {
  const dashboard = await getGameMfdDashboardById(dashboardId);
  if (!dashboard?.permissions.canManage) notFound();

  return <DashboardEditorLoader dashboard={dashboard} />;
};
