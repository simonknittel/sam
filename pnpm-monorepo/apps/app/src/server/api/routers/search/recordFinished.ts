import { getApplicationContext, toActor } from "@/modules/application";
import {
  recordFinishedSearch,
  recordFinishedSearchInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * Not a server action: the browser sends the record while the router opens the
 * page of the hit, and a server action would delay the page
 */
export const recordFinished = protectedProcedure
  .input(recordFinishedSearchInputSchema)
  .mutation(async ({ ctx, input }) => {
    try {
      await recordFinishedSearch(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toTrpcError(error, "Failed to record a finished search");
    }
  });
