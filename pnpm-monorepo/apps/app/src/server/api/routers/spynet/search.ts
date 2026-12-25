import { getApplicationContext, toActor } from "@/modules/application";
import { findSpynetSearchHits } from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";
import { searchInputSchema } from "../search/searchInputSchema";
import { withDuration } from "../search/withDuration";

export const search = protectedProcedure
  .input(searchInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      const actor = await toActor(ctx.session);

      return await withDuration(async () => ({
        hits: await findSpynetSearchHits(getApplicationContext(), actor, input),
      }));
    } catch (error) {
      throw toTrpcError(error, "Failed to search the Spynet");
    }
  });
