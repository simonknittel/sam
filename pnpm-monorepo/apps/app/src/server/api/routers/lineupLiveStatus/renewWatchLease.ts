import { toActor } from "@/modules/application";
import {
  renewLineupWatchLease,
  renewLineupWatchLeaseInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { runWatchLeaseRenewal } from "../remoteControlProgram/watchLeaseRenewal";

/**
 * Registers or renews the watch lease of one state of one consumer client of
 * the lineup status (see `renewLineupWatchLease()` of the application
 * package and `runWatchLeaseRenewal()`)
 */
export const renewWatchLease = protectedProcedure
  .input(renewLineupWatchLeaseInputSchema)
  .mutation(async ({ ctx, input }) =>
    runWatchLeaseRenewal(async (context) =>
      renewLineupWatchLease(context, await toActor(ctx.session), input),
    ),
  );
