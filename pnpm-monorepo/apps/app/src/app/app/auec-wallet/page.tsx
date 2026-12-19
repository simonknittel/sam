import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { AuecWalletGuide } from "@/modules/auec-wallet/components/AuecWalletGuide";
import { BundleLoader } from "@/modules/auec-wallet/components/BundleLoader";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { ProgramSwitch } from "@/modules/remote-control-program/components/ProgramSwitch";
import { AppId } from "@sam-monorepo/domain";

/**
 * The access rule of the app is the Remote Control Program (decision 24 of
 * `docs/architecture/remote-control-program/README.md`). It also refuses an admin who
 * assumes the user.
 */
export default async function Page() {
  await authorizeAppPage(AppId.AuecWallet, "/app/auec-wallet");

  return (
    <>
      {/* The guide is outside of the error boundary, thus it also shows
          while the wallet fails */}
      <AuecWalletGuide className="mb-4" />

      <ProgramSwitch>
        <SuspenseWithErrorBoundaryTile>
          <BundleLoader />
        </SuspenseWithErrorBoundaryTile>
      </ProgramSwitch>
    </>
  );
}
