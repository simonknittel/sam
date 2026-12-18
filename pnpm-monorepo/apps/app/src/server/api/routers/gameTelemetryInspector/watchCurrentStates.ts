import { getApplicationContext, toActor } from "@/modules/application";
import {
  watchGameTelemetryInspectorStates,
  watchGameTelemetryInspectorStatesInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * The one request of the consumer client of the Game Telemetry Inspector:
 * the renewal of its watch leases when it is due, and the snapshot of the
 * current states of the selected citizen (see
 * `watchGameTelemetryInspectorStates()` of the application package). A
 * mutation like `lineupLiveStatus.watchCurrentStates`: an open tab of an
 * older release still calls the procedure after a deploy, thus a change of
 * its input or output needs a new procedure.
 */
export const watchCurrentStates = protectedProcedure
  .input(watchGameTelemetryInspectorStatesInputSchema)
  .mutation(async ({ ctx, input }) => {
    try {
      return await watchGameTelemetryInspectorStates(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toTrpcError(error, "Failed to watch the current states");
    }
  });
