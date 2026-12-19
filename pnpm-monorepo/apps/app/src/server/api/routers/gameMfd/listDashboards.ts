import { getApplicationContext, toActor } from "@/modules/application";
import { listGameMfdDashboards } from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * The dashboards that the viewer can see, without their configuration (see
 * `listGameMfdDashboards()` of the application package)
 */
export const listDashboards = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await listGameMfdDashboards(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toRemoteControlProgramTrpcError(
      error,
      "Failed to list the dashboards of the Game MFD",
    );
  }
});
