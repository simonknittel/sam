import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { ManufacturersTile } from "@/modules/fleet/components/ManufacturersTile";
import { AppId } from "@sam-monorepo/domain";

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Fleet,
    "/app/fleet/settings/manufacturers",
  );
  await authentication.authorizePage(
    "manufacturersSeriesAndVariants",
    "manage",
  );

  return (
    <SuspenseWithErrorBoundaryTile>
      <ManufacturersTile />
    </SuspenseWithErrorBoundaryTile>
  );
}
