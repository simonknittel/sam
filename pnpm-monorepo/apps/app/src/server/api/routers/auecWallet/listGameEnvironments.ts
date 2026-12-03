import { getApplicationContext, toActor } from "@/modules/application";
import {
  listAuecWalletGameEnvironments,
  listAuecWalletGameEnvironmentsInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * The game environments of the wallet balance of one owner (see
 * `listAuecWalletGameEnvironments()` of the application package)
 */
export const listGameEnvironments = protectedProcedure
  .input(listAuecWalletGameEnvironmentsInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      return await listAuecWalletGameEnvironments(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toRemoteControlProgramTrpcError(
        error,
        "Failed to list the game environments of the aUEC Wallet",
      );
    }
  });
