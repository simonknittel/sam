import { getApplicationContext, toActor } from "@/modules/application";
import { listFriends as listFriendsUseCase } from "@sam-monorepo/application";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "../remoteControlProgram/toRemoteControlProgramTrpcError";

/**
 * The viewer and the citizens who share live data of the game with the
 * viewer, and whether they are active (see `listFriends()` of the application
 * package)
 */
export const listFriends = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await listFriendsUseCase(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toRemoteControlProgramTrpcError(error, "Failed to list the friends");
  }
});
