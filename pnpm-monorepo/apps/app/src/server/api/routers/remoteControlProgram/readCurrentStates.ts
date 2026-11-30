import { getApplicationContext, toActor } from "@/modules/application";
import {
  readCurrentStatesInputSchema,
  readCurrentStates as readCurrentStatesUseCase,
} from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * @deprecated Only for the open tabs of the releases before
 * `readCurrentStatesSnapshot`: they read the snapshot without the time of
 * SAM. Remove this procedure in the release after the first release with
 * `readCurrentStatesSnapshot`.
 */
export const readCurrentStates = protectedProcedure
  .input(readCurrentStatesInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      const { states } = await readCurrentStatesUseCase(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
      return states;
    } catch (error) {
      throw toTrpcError(error, "Failed to read the current states");
    }
  });
