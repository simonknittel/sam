import { getApplicationContext, toActor } from "@/modules/application";
import {
  findSpynetSearchHits,
  searchQuerySchema,
} from "@sam-monorepo/application";
import { SearchMatchKind } from "@sam-monorepo/domain";
import * as z from "zod";
import { protectedProcedure, toTrpcError } from "../../trpc";
import { withDuration } from "../search/withDuration";

export const search = protectedProcedure
  .input(
    z.object({ query: searchQuerySchema, match: z.enum(SearchMatchKind) }),
  )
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
