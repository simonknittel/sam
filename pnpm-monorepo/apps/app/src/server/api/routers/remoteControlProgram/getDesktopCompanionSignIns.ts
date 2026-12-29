import { getDesktopCompanionSignIns as getDesktopCompanionSignInsQuery } from "@/modules/remote-control-program/queries/getDesktopCompanionSignIns";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "./toRemoteControlProgramTrpcError";

/**
 * Not a part of `getSharingPopover`: the rest of the popover must work also
 * while the API service does not answer
 */
export const getDesktopCompanionSignIns = protectedProcedure.query(async () => {
  try {
    return await getDesktopCompanionSignInsQuery();
  } catch (error) {
    throw toRemoteControlProgramTrpcError(
      error,
      "Failed to read the sign-ins of the desktop companion",
    );
  }
});
