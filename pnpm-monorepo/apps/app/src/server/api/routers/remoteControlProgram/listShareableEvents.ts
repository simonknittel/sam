import { getApplicationContext, toActor } from "@/modules/application";
import { listShareableEvents as listShareableEventsUseCase } from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

/**
 * The events of the picker of the grantee kind "Event-Teilnehmer" in the
 * sharing popover (see `listShareableEvents()` of the application package).
 * The form reads them only for this kind, not with the data of the popover.
 */
export const listShareableEvents = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await listShareableEventsUseCase(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toTrpcError(error, "Failed to list the shareable events");
  }
});
