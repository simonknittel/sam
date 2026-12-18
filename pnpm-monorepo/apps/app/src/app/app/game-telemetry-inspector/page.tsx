import { isRemoteControlProgramTurnedOff } from "@/modules/application/isRemoteControlProgramTurnedOff";
import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import Note from "@/modules/common/components/Note";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { GameTelemetryInspector } from "@/modules/game-telemetry-inspector/components/GameTelemetryInspector";
import { GameTelemetryInspectorGuide } from "@/modules/game-telemetry-inspector/components/GameTelemetryInspectorGuide";
import { AppId } from "@sam-monorepo/domain";

/**
 * The access rule of the app is the Remote Control Program (decision 24 of
 * `docs/architecture/remote-control-program/README.md`), like the aUEC
 * Wallet. It also refuses an admin who assumes the user.
 */
export default async function Page() {
  await authorizeAppPage(
    AppId.GameTelemetryInspector,
    "/app/game-telemetry-inspector",
  );

  return (
    <>
      {/* The guide is outside of the error boundary, thus it also shows
          while the inspector fails */}
      <GameTelemetryInspectorGuide className="mb-4" />

      {(await isRemoteControlProgramTurnedOff()) ? (
        <Note
          type="info"
          message="Das Remote Control Program ist derzeit abgeschaltet."
        />
      ) : (
        <SuspenseWithErrorBoundaryTile>
          <GameTelemetryInspector />
        </SuspenseWithErrorBoundaryTile>
      )}
    </>
  );
}
