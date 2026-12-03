import { getApplicationContext, toActor } from "@/modules/application";
import {
  readAuecWalletBalance,
  readAuecWalletBalanceInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * The points of the graph and the sums of the range and of the comparison
 * range (see `readAuecWalletBalance()` of the application package). The
 * sums are a `bigint`, which superjson carries to the client.
 */
export const readBalance = protectedProcedure
  .input(readAuecWalletBalanceInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      return await readAuecWalletBalance(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toRemoteControlProgramTrpcError(
        error,
        "Failed to read the aUEC Wallet balance",
      );
    }
  });
