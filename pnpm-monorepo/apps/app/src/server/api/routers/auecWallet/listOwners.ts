import { getApplicationContext, toActor } from "@/modules/application";
import { listAuecWalletOwners } from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * The viewer and the other owners whose wallet balance the viewer can read
 * now, with the access hints of each owner (see `listAuecWalletOwners()` of
 * the application package)
 */
export const listOwners = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await listAuecWalletOwners(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toRemoteControlProgramTrpcError(
      error,
      "Failed to list the owners of the aUEC Wallet",
    );
  }
});
