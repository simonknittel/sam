import { getApplicationContext, toActor } from "@/modules/application";
import { GAME_MFD_ERROR_TEXTS } from "@/modules/game-mfd/utils/gameMfdErrorTexts";
import {
  NotFoundError,
  readGameMfdDashboard,
  readGameMfdDashboardInputSchema,
} from "@sam-monorepo/application";
import { TRPCError } from "@trpc/server";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * The configuration of one dashboard, never the data of the game (see
 * `readGameMfdDashboard()` of the application package)
 */
export const readDashboard = protectedProcedure
  .input(readGameMfdDashboardInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      return await readGameMfdDashboard(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      if (error instanceof NotFoundError)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: GAME_MFD_ERROR_TEXTS[error.message],
        });

      throw toRemoteControlProgramTrpcError(
        error,
        "Failed to read a dashboard of the Game MFD",
      );
    }
  });
