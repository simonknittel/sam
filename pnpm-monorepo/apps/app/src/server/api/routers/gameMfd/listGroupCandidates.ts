import { getApplicationContext, toActor } from "@/modules/application";
import { listGameMfdGroupCandidates } from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * The citizens whom the group widgets of the Game MFD can list, with their
 * actions and the flags from their stored states (see
 * `listGameMfdGroupCandidates()` of the application package). It creates no
 * watch lease.
 */
export const listGroupCandidates = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await listGameMfdGroupCandidates(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toRemoteControlProgramTrpcError(
      error,
      "Failed to list the candidates of the group widgets",
    );
  }
});
