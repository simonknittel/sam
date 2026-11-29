import { getApplicationContext, toActor } from "@/modules/application";
import {
  readCurrentStatesInputSchema,
  readCurrentStates as readCurrentStatesUseCase,
} from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * The snapshot of the current states of some owners for the consumer client
 * (see `readCurrentStates()` of the application package). A procedure and
 * not a server action: the consumer reads in the background, and the id of
 * a server action changes with each deploy.
 */
export const readCurrentStates = protectedProcedure
  .input(readCurrentStatesInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      return await readCurrentStatesUseCase(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toTrpcError(error, "Failed to read the current states");
    }
  });
