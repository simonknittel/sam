import { getApplicationContext, toActor } from "@/modules/application";
import {
  watchCurrentStatesInputSchema,
  watchCurrentStates as watchCurrentStatesUseCase,
} from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * The one request of each consumer client of the states: the renewal of its
 * watch leases when it is due, the snapshot of the current states with the
 * end of each live access, and the time of SAM (see `watchCurrentStates()`
 * of the application package). A mutation and not a server action: the
 * consumer sends it in the background, and the id of a server action changes
 * with each deploy. An open tab of an older release still calls the
 * procedure after a deploy, thus a change of its input or output needs a new
 * procedure.
 */
export const watchCurrentStates = protectedProcedure
  .input(watchCurrentStatesInputSchema)
  .mutation(async ({ ctx, input }) => {
    try {
      return await watchCurrentStatesUseCase(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toTrpcError(error, "Failed to watch the current states");
    }
  });
