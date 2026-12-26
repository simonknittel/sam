import {
  searchQuerySchema,
  searchTypeFilterSchema,
} from "@sam-monorepo/application";
import { SearchMatchKind } from "@sam-monorepo/domain";
import * as z from "zod";

export const searchInputSchema = z.object({
  query: searchQuerySchema,
  match: z.enum(SearchMatchKind),
  types: searchTypeFilterSchema,
});
