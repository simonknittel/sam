import { getApplicationContext, toActor } from "@/modules/application";
import {
  watchFriendStates,
  watchFriendStatesInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * The one request of the consumer client of the open friend list (see
 * `watchFriendStates()` of the application package). A mutation like
 * `lineupLiveStatus.watchCurrentStates`: an open tab of an older release
 * still calls the procedure after a deploy, thus a change of its input or
 * output needs a new procedure.
 */
export const watchCurrentStates = protectedProcedure
  .input(watchFriendStatesInputSchema)
  .mutation(async ({ ctx, input }) => {
    try {
      return await watchFriendStates(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toTrpcError(error, "Failed to watch the current states");
    }
  });
