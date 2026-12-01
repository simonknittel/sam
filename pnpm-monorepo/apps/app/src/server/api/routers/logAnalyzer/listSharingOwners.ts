import { getApplicationContext, toActor } from "@/modules/application";
import { listLogAnalyzerSharingOwners } from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * The other owners whose entries the viewer can read now, with their grants
 * (see `listLogAnalyzerSharingOwners()` of the application package). The
 * consumer client reads it again at short intervals, separate from the
 * renewals of its watch lease, and reads a new snapshot when the list
 * changes.
 */
export const listSharingOwners = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await listLogAnalyzerSharingOwners(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toTrpcError(error, "Failed to list the sharing owners");
  }
});
