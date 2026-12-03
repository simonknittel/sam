import { getApplicationContext, toActor } from "@/modules/application";
import {
  readAuecWalletLogEntries,
  readAuecWalletLogEntriesInputSchema,
} from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * One page of the log entries of the aUEC types, newest first (see
 * `readAuecWalletLogEntries()` of the application package)
 */
export const readLogEntries = protectedProcedure
  .input(readAuecWalletLogEntriesInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      return await readAuecWalletLogEntries(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toRemoteControlProgramTrpcError(
        error,
        "Failed to read the aUEC Wallet log entries",
      );
    }
  });
