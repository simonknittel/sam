import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { canChooseCitizens } from "@/modules/citizen/utils/canChooseCitizens";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { Link } from "@/modules/common/components/Link";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { Tile } from "@/modules/common/components/Tile";
import { TransferOwnership } from "@/modules/common/components/TransferOwnership";
import { transferGameMfdDashboardOwnership } from "@/modules/game-mfd/actions/transferGameMfdDashboardOwnership";
import { DashboardSharingForm } from "@/modules/game-mfd/components/sharing/DashboardSharingForm";
import { getGameMfdDashboardById } from "@/modules/game-mfd/queries/getGameMfdDashboardById";
import { getGameMfdDashboardPath } from "@/modules/game-mfd/utils/gameMfdPaths";
import { ProgramSwitch } from "@/modules/remote-control-program/components/ProgramSwitch";
import {
  AccessGranteeKind,
  AppId,
  isEveryoneGrant,
} from "@sam-monorepo/domain";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FaArrowLeft } from "react-icons/fa";

export const metadata: Metadata = {
  title: "Freigabe",
};

const PAGE_PATH = "/app/game-mfd/[dashboardId]/sharing";

export default async function Page({ params }: PageProps<typeof PAGE_PATH>) {
  await authorizeAppPage(AppId.GameMfd, PAGE_PATH);
  const { dashboardId } = await params;

  return (
    <MaxWidthContent>
      <SuspenseWithErrorBoundaryTile>
        <ProgramSwitch>
          <DashboardSharing dashboardId={dashboardId} />
        </ProgramSwitch>
      </SuspenseWithErrorBoundaryTile>
    </MaxWidthContent>
  );
}

interface DashboardSharingProps {
  readonly dashboardId: string;
}

const DashboardSharing = async ({ dashboardId }: DashboardSharingProps) => {
  const [dashboard, showsTransfer] = await Promise.all([
    getGameMfdDashboardById(dashboardId),
    canChooseCitizens(),
  ]);
  /** 404 and not 403: the link to this page is also not there */
  if (!dashboard?.permissions.canChangeAccess) notFound();

  const { id, name, owner, grants, permissions } = dashboard;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button2
          as={Link}
          href={getGameMfdDashboardPath(id)}
          variant={Button2Variant.IconOnly}
          tooltip="Zurück zum Dashboard"
        >
          <FaArrowLeft />
        </Button2>

        <h1 className="min-w-0 font-mono text-xl font-bold wrap-anywhere uppercase">
          <span className="text-neutral-500">Freigabe //</span> {name}
        </h1>
      </div>

      <Tile heading="Teilen">
        <p className="mb-4 text-sm text-neutral-400">
          Du teilst nur das Dashboard. Alle sehen darin ihre eigenen Spieldaten.
          In einer Gruppe sieht jeder nur die Live-Daten der Citizens, die sie
          mit ihm teilen.
        </p>

        <DashboardSharingForm
          dashboardId={id}
          isSharedWithEveryone={grants.some(isEveryoneGrant)}
          roleIds={grants.flatMap(({ grantee }) =>
            grantee.kind === AccessGranteeKind.Role ? [grantee.roleId] : [],
          )}
          citizenIds={grants.flatMap(({ grantee }) =>
            grantee.kind === AccessGranteeKind.Citizen
              ? [grantee.citizenId]
              : [],
          )}
        />
      </Tile>

      {permissions.canTransferOwner && showsTransfer && (
        <Tile heading="Besitz">
          <p className="mb-4 text-sm text-neutral-400">
            Wenn das Dashboard danach nicht mit dir geteilt ist, siehst du es
            nicht mehr.
          </p>

          <TransferOwnership
            action={transferGameMfdDashboardOwnership}
            itemId={id}
            currentOwnerId={owner?.id ?? null}
            buttonLabel="Besitz übertragen"
            heading="Besitz übertragen"
            description="Der ausgewählte Citizen kann das Dashboard dann bearbeiten, teilen und löschen."
          />
        </Tile>
      )}
    </div>
  );
};
