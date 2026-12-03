import { getApplicationContext, toActor } from "@/modules/application";
import { getSharingPopover as getSharingPopoverQuery } from "@/modules/remote-control-program/queries/getSharingPopover";
import { protectedProcedure } from "../../trpc";
import { toRemoteControlProgramTrpcError } from "./toRemoteControlProgramTrpcError";

/**
 * The data of the sharing popover (see `getSharingPopover()`). The shell
 * renders the popover in the top bar and in the mobile action bar, and the
 * server loader of the mobile action bar gives no data to the client. Thus
 * the popover reads it in the browser, at each open, because the presence
 * of the runtimes changes all the time.
 */
export const getSharingPopover = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await getSharingPopoverQuery(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toRemoteControlProgramTrpcError(
      error,
      "Failed to read the sharing popover",
    );
  }
});
