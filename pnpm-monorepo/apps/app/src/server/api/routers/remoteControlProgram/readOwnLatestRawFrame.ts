import { getApplicationContext, toActor } from "@/modules/application";
import { readOwnLatestRawFrame as readOwnLatestRawFrameUseCase } from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "./toRemoteControlProgramTrpcError";

/**
 * The newest raw frame of the Game Telemetry of the user, with its decoded
 * fields (see `readOwnLatestRawFrame()` of the application package). Only
 * the own frames. For the inspection of the data that the game sends.
 */
export const readOwnLatestRawFrame = protectedProcedure.query(
  async ({ ctx }) => {
    try {
      return await readOwnLatestRawFrameUseCase(
        getApplicationContext(),
        await toActor(ctx.session),
      );
    } catch (error) {
      throw toRemoteControlProgramTrpcError(
        error,
        "Failed to read the own latest raw frame",
      );
    }
  },
);
