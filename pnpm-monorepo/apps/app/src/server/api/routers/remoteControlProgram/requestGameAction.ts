import { getApplicationContext, toActor } from "@/modules/application";
import {
  ConflictError,
  NotFoundError,
  requestGameActionInputSchema,
  requestGameAction as requestGameActionUseCase,
  ValidationError,
} from "@sam-monorepo/application";
import { TRPCError } from "@trpc/server";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "./toRemoteControlProgramTrpcError";

/**
 * Requests one game action in the game of the owner, and waits for its
 * result (see `requestGameAction()` of the application package). A refusal
 * of the remote access layer or of the runtime, a missing runtime and the
 * end of the wait are results, not errors. The request takes a maximum of
 * approximately 17 seconds.
 */
export const requestGameAction = protectedProcedure
  .input(requestGameActionInputSchema)
  .mutation(async ({ ctx, input }) => {
    try {
      return await requestGameActionUseCase(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      if (error instanceof NotFoundError)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Diesen Citizen gibt es nicht.",
        });

      if (error instanceof ConflictError)
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Zu viele Aktionen in kurzer Zeit. Warte einen Moment.",
        });

      if (error instanceof ValidationError)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Diese Aktion kann man nicht gedrückt halten.",
        });

      throw toRemoteControlProgramTrpcError(
        error,
        "Failed to request a game action",
      );
    }
  });
