import { getApplicationContext, toActor } from "@/modules/application";
import { listAuecWalletPatches } from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * All releases of the LIVE patches (see `listAuecWalletPatches()` of the
 * application package)
 */
export const listPatches = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await listAuecWalletPatches(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toTrpcError(error, "Failed to list the patches of the aUEC Wallet");
  }
});
