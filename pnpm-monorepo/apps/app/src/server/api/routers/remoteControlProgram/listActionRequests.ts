import { getApplicationContext, toActor } from "@/modules/application";
import {
  listActionRequestsInputSchema,
  listActionRequests as listActionRequestsUseCase,
  ValidationError,
} from "@sam-monorepo/application";
import { TRPCError } from "@trpc/server";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "./toRemoteControlProgramTrpcError";

/**
 * One page of the action log of the owner, the newest requests first (see
 * `listActionRequests()` of the application package): for the owner all
 * requests to the own runtimes, for a different citizen only the own
 * requests to the owner
 */
export const listActionRequests = protectedProcedure
  .input(listActionRequestsInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      return await listActionRequestsUseCase(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      if (error instanceof ValidationError)
        throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown cursor" });

      throw toRemoteControlProgramTrpcError(
        error,
        "Failed to list the action requests",
      );
    }
  });
