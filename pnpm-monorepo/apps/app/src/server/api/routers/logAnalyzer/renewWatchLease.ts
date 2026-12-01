import { toActor } from "@/modules/application";
import {
  renewLogAnalyzerWatchLease,
  renewLogAnalyzerWatchLeaseInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { runWatchLeaseRenewal } from "../remoteControlProgram/watchLeaseRenewal";

/**
 * Registers or renews the watch lease of one consumer client of the Log
 * Analyzer (see `renewLogAnalyzerWatchLease()` of the application package
 * and `runWatchLeaseRenewal()`)
 */
export const renewWatchLease = protectedProcedure
  .input(renewLogAnalyzerWatchLeaseInputSchema)
  .mutation(async ({ ctx, input }) =>
    runWatchLeaseRenewal(async (context) =>
      renewLogAnalyzerWatchLease(context, await toActor(ctx.session), input),
    ),
  );
