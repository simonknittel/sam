import { getApplicationContext, toActor } from "@/modules/application";
import { listGameTelemetryInspectorOwners } from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * The viewer and the other owners whose Game Telemetry the viewer can
 * inspect now, with the live states and the actions that their grants give
 * (see `listGameTelemetryInspectorOwners()` of the application package)
 */
export const listOwners = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await listGameTelemetryInspectorOwners(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toRemoteControlProgramTrpcError(
      error,
      "Failed to list the owners of the Game Telemetry Inspector",
    );
  }
});
