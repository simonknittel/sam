import { getApplicationContext, toActor } from "@/modules/application";
import {
  renewLogAnalyzerWatchLease,
  renewLogAnalyzerWatchLeaseInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * Registers or renews the watch lease of one consumer client of the Log
 * Analyzer (see `renewLogAnalyzerWatchLease()` of the application package).
 * A mutation and not a server action: the consumer renews it in the
 * background, and the id of a server action changes with each deploy.
 */
export const renewWatchLease = protectedProcedure
  .input(renewLogAnalyzerWatchLeaseInputSchema)
  .mutation(async ({ ctx, input }) => {
    try {
      return await renewLogAnalyzerWatchLease(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toTrpcError(error, "Failed to renew a watch lease");
    }
  });
