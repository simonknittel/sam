import type { ApplicationContext, SearchContent } from "../context.js";
import { withSpan } from "../withSpan.js";
import { SEARCH_CONTENT_DEFINITIONS } from "./searchContentDefinitions.js";

/** The parts of the context that the job needs */
export type SearchIndexJobContext = Pick<
  ApplicationContext,
  "prisma" | "now" | "log" | "tracer" | "searchIndex"
>;

export interface SynchronizeSearchIndexOutput {
  /** False when the search index is not configured or still busy */
  readonly synchronized: boolean;
  readonly contentCount: number;
  readonly updatedCount: number;
  readonly deletedCount: number;
}

/** The first fill takes approximately 20 minutes */
const MAXIMUM_BUSY_MILLISECONDS = 60 * 60 * 1_000;

const SKIPPED: SynchronizeSearchIndexOutput = {
  synchronized: false,
  contentCount: 0,
  updatedCount: 0,
  deletedCount: 0,
};

const loadAllContents = async (
  context: SearchIndexJobContext,
): Promise<SearchContent[]> => {
  const contents = await Promise.all(
    SEARCH_CONTENT_DEFINITIONS.map(async ({ type, hasMeaning, loadContents }) =>
      (await loadContents(context)).map((content) => ({
        ...content,
        type,
        hasMeaning,
      })),
    ),
  );

  return contents.flat();
};

/**
 * Makes the search index the same as the database. The function does nothing
 * while the search index still processes the changes of an earlier run (for
 * example the first fill, which takes many minutes): else each run sends the
 * same changes again.
 */
export const synchronizeSearchIndex = (
  context: SearchIndexJobContext,
): Promise<SynchronizeSearchIndexOutput> =>
  withSpan(context, "synchronizeSearchIndex", async () => {
    const { searchIndex, log } = context;
    if (!searchIndex) {
      log.warn("The search index is not configured");
      return SKIPPED;
    }

    const { busySince, recentErrorCodes } = await searchIndex.getState();
    if (recentErrorCodes.length > 0)
      log.error("The search index refused changes", { recentErrorCodes });
    if (busySince) {
      // The failed run gives an alarm: else nobody sees that the index is old
      if (
        context.now().getTime() - busySince.getTime() >
        MAXIMUM_BUSY_MILLISECONDS
      )
        throw new Error("The search index does not finish its changes");

      return SKIPPED;
    }

    const contents = await loadAllContents(context);

    return {
      synchronized: true,
      contentCount: contents.length,
      ...(await searchIndex.synchronize(contents)),
    };
  });
