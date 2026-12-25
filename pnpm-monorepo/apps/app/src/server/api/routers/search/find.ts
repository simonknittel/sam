import { getApplicationContext, toActor } from "@/modules/application";
import { findLinkedSearchHits } from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";
import { searchInputSchema } from "./searchInputSchema";
import { withDuration } from "./withDuration";

export const find = protectedProcedure
  .input(searchInputSchema)
  .query(async ({ ctx, input }) => {
    try {
      const actor = await toActor(ctx.session);

      return await withDuration(async () => ({
        hits: await findLinkedSearchHits(getApplicationContext(), actor, input),
      }));
    } catch (error) {
      throw toTrpcError(error, "Failed to search the content of all apps");
    }
  });
