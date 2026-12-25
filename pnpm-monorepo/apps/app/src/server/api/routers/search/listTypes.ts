import { getApplicationContext, toActor } from "@/modules/application";
import { listSearchContentTypes } from "@sam-monorepo/application";
import { protectedProcedure, toTrpcError } from "../../trpc";

export const listTypes = protectedProcedure.query(async ({ ctx }) => {
  try {
    return await listSearchContentTypes(
      getApplicationContext(),
      await toActor(ctx.session),
    );
  } catch (error) {
    throw toTrpcError(error, "Failed to list the types of the search");
  }
});
