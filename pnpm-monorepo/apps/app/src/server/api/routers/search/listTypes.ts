import { getApplicationContext, toActor } from "@/modules/application";
import { listSearchContentTypes } from "@sam-monorepo/application";
import { SearchContentAge } from "@sam-monorepo/domain";
import * as z from "zod";
import { protectedProcedure, toTrpcError } from "../../trpc";

export const listTypes = protectedProcedure
  .input(z.object({ age: z.enum(SearchContentAge).optional() }))
  .query(async ({ ctx, input }) => {
    try {
      return await listSearchContentTypes(
        getApplicationContext(),
        await toActor(ctx.session),
        input,
      );
    } catch (error) {
      throw toTrpcError(error, "Failed to list the types of the search");
    }
  });
