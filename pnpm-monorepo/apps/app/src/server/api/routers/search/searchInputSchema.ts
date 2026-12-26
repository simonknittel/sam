import {
  searchQuerySchema,
  searchTypeFilterSchema,
} from "@sam-monorepo/application";
import { SearchContentAge, SearchMatchKind } from "@sam-monorepo/domain";
import * as z from "zod";

export const searchInputSchema = z.object({
  query: searchQuerySchema,
  match: z.enum(SearchMatchKind),
  types: searchTypeFilterSchema,
  /** Only the results page can find outdated items */
  age: z.enum(SearchContentAge).default(SearchContentAge.Current),
});
