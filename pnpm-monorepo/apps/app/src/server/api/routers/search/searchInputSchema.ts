import { searchQuerySchema } from "@sam-monorepo/application";
import { SearchContentType, SearchMatchKind } from "@sam-monorepo/domain";
import * as z from "zod";

export const searchInputSchema = z
  .object({
    query: searchQuerySchema,
    match: z.enum(SearchMatchKind),
    /** The filter of the user. Null: all types. */
    type: z.enum(SearchContentType).nullable().default(null),
  })
  .transform(({ type, ...input }) => ({
    ...input,
    types: type ? [type] : undefined,
  }));
