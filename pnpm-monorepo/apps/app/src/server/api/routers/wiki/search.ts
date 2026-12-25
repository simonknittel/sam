import { getApplicationContext, toActor } from "@/modules/application";
import {
  findWikiSearchResults,
  searchQuerySchema,
  toWikiScopeTarget,
  wikiScopeInputSchema,
} from "@sam-monorepo/application";
import { SearchMatchKind } from "@sam-monorepo/domain";
import * as z from "zod";
import { protectedProcedure, toTrpcError } from "../../trpc";
import { withDuration } from "../search/withDuration";

export const search = protectedProcedure
  .input(
    wikiScopeInputSchema.safeExtend({
      query: searchQuerySchema,
      match: z.enum(SearchMatchKind),
    }),
  )
  .query(async ({ ctx, input }) => {
    try {
      const actor = await toActor(ctx.session);

      return await withDuration(async () => {
        const { tags, pages } = await findWikiSearchResults(
          getApplicationContext(),
          actor,
          {
            query: input.query,
            match: input.match,
            target: toWikiScopeTarget(input),
          },
        );

        return { tags, hits: pages };
      });
    } catch (error) {
      throw toTrpcError(error, "Failed to search the wiki");
    }
  });
