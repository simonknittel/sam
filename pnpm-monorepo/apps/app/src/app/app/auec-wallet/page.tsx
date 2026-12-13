import { getRequestActor } from "@/modules/application";
import { isRemoteControlProgramTurnedOff } from "@/modules/application/isRemoteControlProgramTurnedOff";
import { AuecWalletGuide } from "@/modules/auec-wallet/components/AuecWalletGuide";
import { BundleLoader } from "@/modules/auec-wallet/components/BundleLoader";
import { requireAuthenticationPage } from "@/modules/auth/server";
import Note from "@/modules/common/components/Note";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { canUseRemoteControlProgram } from "@sam-monorepo/application";
import { forbidden } from "next/navigation";

export default async function Page() {
  await requireAuthenticationPage("/app/auec-wallet");

  /**
   * The aUEC Wallet is a consumer app of the Remote Control Program without a
   * permission of its own (decision 24 of
   * `docs/architecture/remote-control-program/README.md`). The check also refuses an
   * admin who assumes the user.
   */
  if (!canUseRemoteControlProgram(await getRequestActor())) forbidden();

  return (
    <>
      {/* The guide is outside of the error boundary, thus it also shows
          while the wallet fails */}
      <AuecWalletGuide className="mb-4" />

      {(await isRemoteControlProgramTurnedOff()) ? (
        <Note
          type="info"
          message="Das Remote Control Program ist derzeit abgeschaltet."
        />
      ) : (
        <SuspenseWithErrorBoundaryTile>
          <BundleLoader />
        </SuspenseWithErrorBoundaryTile>
      )}
    </>
  );
}
