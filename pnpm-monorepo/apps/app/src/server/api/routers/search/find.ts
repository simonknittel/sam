import { getApplicationContext, toActor } from "@/modules/application";
import {
  findLinkedSearchHits,
  searchQuerySchema,
} from "@sam-monorepo/application";
import { SearchMatchKind } from "@sam-monorepo/domain";
import * as z from "zod";
import { protectedProcedure, toTrpcError } from "../../trpc";
import { withDuration } from "./withDuration";

export const find = protectedProcedure
  .input(
    z.object({ query: searchQuerySchema, match: z.enum(SearchMatchKind) }),
  )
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
