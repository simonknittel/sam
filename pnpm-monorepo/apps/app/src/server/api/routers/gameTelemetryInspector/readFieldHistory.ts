import { getApplicationContext, toActor } from "@/modules/application";
import {
  readGameTelemetryFieldHistory,
  readGameTelemetryFieldHistoryInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * The history of one field of the Game Telemetry of a citizen, in the time
 * that the viewer can read (see `readGameTelemetryFieldHistory()` of the
 * application package)
 */
export const readFieldHistory = protectedProcedure
  .input(readGameTelemetryFieldHistoryInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      return await readGameTelemetryFieldHistory(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toRemoteControlProgramTrpcError(
        error,
        "Failed to read the history of a field of the Game Telemetry",
      );
    }
  });
