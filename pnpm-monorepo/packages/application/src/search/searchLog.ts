import type {
  SearchContentAge,
  SearchContentType,
  SearchPlace,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";

export interface SearchAttempt {
  readonly place: SearchPlace;
  readonly query: string;
  /** The filter of the search. Undefined without a filter. */
  readonly types?: readonly SearchContentType[] | undefined;
  /** Undefined when the search finds current and outdated items */
  readonly age?: SearchContentAge | undefined;
}

export interface FinishedSearch extends SearchAttempt {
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
 * The records are the source of the search analytics of the maintainers.
 * Exception to the rule of `Logger`: they contain the search term and the user
 * on purpose, because only the maintainers can read the log.
 */
const toLogArguments = (
  actor: Actor,
  { place, query, types, age }: SearchAttempt,
) => ({
  place,
  query,
  types: types?.join(",") ?? null,
  age: age ?? null,
  userId: actor.userId,
  citizenId: actor.citizen?.id ?? null,
  citizenHandle: actor.citizen?.handle ?? null,
});

/**
 * One record for each text that the search gets, also while the user types and
 * when the search fails. Call it only for the exact search: the search by
 * meaning gets the same text and is not a second attempt.
 */
export const logSearchAttempt = (
  { log }: Pick<ApplicationContext, "log">,
  actor: Actor,
  attempt: SearchAttempt,
) => {
  log.info("Search attempted", toLogArguments(actor, attempt));
};

export const logFinishedSearch = (
  { log }: Pick<ApplicationContext, "log">,
  actor: Actor,
  search: FinishedSearch,
) => {
  const { exactHitCount, meaningHitCount, durationMilliseconds, openedHit } =
    search;

  log.info("Search finished", {
    ...toLogArguments(actor, search),
    exactHitCount,
    meaningHitCount,
    durationMilliseconds: Math.round(durationMilliseconds),
    openedHitType: openedHit?.type ?? null,
    openedHitTitle: openedHit?.title ?? null,
    openedHitPath: openedHit?.path ?? null,
    openedHitMatch: openedHit?.match ?? null,
    openedHitPosition: openedHit?.position ?? null,
  });
};
