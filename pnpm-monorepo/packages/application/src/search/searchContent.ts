import {
  SearchContentType,
  SearchMatchKind,
  SearchPlace,
  type SearchContentStatus,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import {
  DEFAULT_EXACT_HITS,
  findSearchHits,
  MAXIMUM_EXACT_HITS,
  searchQuerySchema,
  type SearchHit,
} from "./findSearchHits.js";
import { logFinishedSearch, logSearchAttempt } from "./searchLog.js";
import { toMarkdownMarks } from "./searchMarks.js";

export const searchContentInputSchema = z.object({
  query: searchQuerySchema,
  types: z
    .array(z.enum(SearchContentType).exclude(["BriefingPage"]))
    .min(1)
    .max(Object.keys(SearchContentType).length)
    .optional()
    .describe("Only the hits of these types. Without it, all types."),
  limit: z
    .int()
    .min(1)
    .max(MAXIMUM_EXACT_HITS)
    .default(DEFAULT_EXACT_HITS)
    .describe("The maximum number of exact hits."),
});

export type SearchContentInput = z.output<typeof searchContentInputSchema>;

export interface SearchContentOutput {
  /** The exact hits, then the hits by meaning. The best match first. */
  readonly hits: {
    readonly type: SearchContentType;
    readonly id: string;
    readonly title: string;
    readonly path: string | null;
    readonly match: SearchMatchKind;
    readonly context: string | null;
    readonly date: string | null;
    readonly status: SearchContentStatus | null;
    /** Plain text, with the matches of an exact hit in `**` */
    readonly preview: string | null;
  }[];
}

const toOutputHit = (hit: SearchHit): SearchContentOutput["hits"][number] => ({
  type: hit.type,
  id: hit.id,
  title: hit.title,
  path: hit.path,
  match: hit.match,
  context: hit.context,
  date: hit.date?.toISOString() ?? null,
  status: hit.status,
  preview: hit.preview === null ? null : toMarkdownMarks(hit.preview),
});

export const searchContent = (
  context: ApplicationContext,
  actor: Actor,
  { query, types, limit }: SearchContentInput,
): Promise<SearchContentOutput> =>
  withSpan(context, "searchContent", async () => {
    const startedAt = performance.now();
    const attempt = { place: SearchPlace.Mcp, query, types };
    logSearchAttempt(context, actor, attempt);

    const input = { query, types, limit };
    const [exactHits, meaningHits] = await Promise.all([
      findSearchHits(context, actor, {
        ...input,
        match: SearchMatchKind.Exact,
      }),
      // The exact hits are still correct when the language model is too slow
      findSearchHits(context, actor, {
        ...input,
        match: SearchMatchKind.Meaning,
      }).catch((error: unknown) => {
        context.log.error("The search by meaning failed", {
          errorName: error instanceof Error ? error.name : typeof error,
        });
        return null;
      }),
    ]);
    const exactIds = new Set(exactHits.map((hit) => hit.id));
    const otherMeaningHits =
      meaningHits?.filter((hit) => !exactIds.has(hit.id)) ?? null;

    logFinishedSearch(context, actor, {
      ...attempt,
      exactHitCount: exactHits.length,
      meaningHitCount: otherMeaningHits?.length ?? null,
      durationMilliseconds: performance.now() - startedAt,
      openedHit: null,
    });

    return {
      hits: [...exactHits, ...(otherMeaningHits ?? [])].map(toOutputHit),
    };
  });
