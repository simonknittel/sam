import type {
  SearchContentAge,
  SearchContentType,
  SearchPlace,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";

export interface FinishedSearch {
  readonly place: SearchPlace;
  readonly query: string;
  /** The filter of the search. Undefined without a filter. */
  readonly types?: readonly SearchContentType[] | undefined;
  /** Undefined when the search found current and outdated items */
  readonly age?: SearchContentAge | undefined;
  readonly exactHitCount: number;
  /** Null when the search by meaning did not run or did not answer in time */
  readonly meaningHitCount: number | null;
  readonly durationMilliseconds: number;
  /** Null when the user opened no hit */
  readonly openedHit: {
    readonly type: string;
    readonly title: string;
    readonly path: string;
    readonly match: string;
    /** 1 for the first hit of the list */
    readonly position: number;
  } | null;
}

/**
 * The source of the search analytics of the maintainers. Exception to the rule
 * of `Logger`: the record contains the search term and the user on purpose,
 * because only the maintainers can read the log.
 */
export const logFinishedSearch = (
  { log }: Pick<ApplicationContext, "log">,
  actor: Actor,
  { openedHit, durationMilliseconds, types, age, ...search }: FinishedSearch,
) => {
  log.info("Search finished", {
    ...search,
    types: types?.join(",") ?? null,
    age: age ?? null,
    durationMilliseconds: Math.round(durationMilliseconds),
    userId: actor.userId,
    citizenId: actor.citizen?.id ?? null,
    citizenHandle: actor.citizen?.handle ?? null,
    openedHitType: openedHit?.type ?? null,
    openedHitTitle: openedHit?.title ?? null,
    openedHitPath: openedHit?.path ?? null,
    openedHitMatch: openedHit?.match ?? null,
    openedHitPosition: openedHit?.position ?? null,
  });
};
