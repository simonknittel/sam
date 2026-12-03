import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { listGamePatches } from "../gamePatches/index.js";
import { MAXIMUM_PAGE_LIMIT } from "../pagination.js";

/**
 * Approximately 4 releases each year fill one page in 25 years. The limit
 * bounds the loop.
 */
const MAXIMUM_PATCH_PAGES = 10;

/** The release of a LIVE patch */
export interface AuecWalletPatch {
  readonly id: string;
  /** For example "4.10.3" */
  readonly version: string;
  /** For example "Vanduul Incursion" */
  readonly name: string | null;
  readonly releasedAt: Date;
  readonly isWipe: boolean;
}

export interface AuecWalletPatches {
  /** The oldest release first */
  readonly patches: AuecWalletPatch[];
}

/**
 * All releases of the LIVE patches (see `listGamePatches()`), for the
 * annotations of the graph and the preset of the current patch. Needs no
 * permission, like `listGamePatches()`.
 */
export const listAuecWalletPatches = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<AuecWalletPatches> => {
  const patches: AuecWalletPatch[] = [];
  let cursor: string | undefined;
  for (let pageCount = 0; pageCount < MAXIMUM_PATCH_PAGES; pageCount++) {
    const page = await listGamePatches(context, actor, {
      limit: MAXIMUM_PAGE_LIMIT,
      cursor,
    });
    patches.push(
      ...page.patches.map((patch) => ({
        id: patch.id,
        version: patch.version,
        name: patch.name,
        releasedAt: new Date(patch.released_at),
        isWipe: patch.is_wipe,
      })),
    );
    if (page.next_cursor === null) break;
    cursor = page.next_cursor;
  }

  return { patches };
};
