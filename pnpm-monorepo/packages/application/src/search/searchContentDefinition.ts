import type {
  AppId,
  SearchContentAge,
  SearchContentType,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext, SearchContent } from "../context.js";

export type SearchContentFields = Omit<SearchContent, "type" | "hasMeaning">;

export interface VisibleContentFilter {
  /**
   * Without it, all items. Only the types of `OUTDATABLE_SEARCH_CONTENT_TYPES`
   * must obey it.
   */
  readonly age?: SearchContentAge | undefined;
}

/** Everything that the search knows about a type of content */
export interface SearchContentDefinition {
  readonly type: SearchContentType;
  /** The app that the content belongs to */
  readonly appId: AppId;
  /**
   * Whether the search by meaning finds the content: only for types with
   * texts, because a name has no meaning that a language model can compare
   */
  readonly hasMeaning: boolean;
  /** All items for the index job, without a permission check */
  readonly loadContents: (
    context: Pick<ApplicationContext, "prisma" | "now">,
  ) => Promise<SearchContentFields[]>;
  /**
   * The ids of the items that the actor can see, with the rules of the lists
   * of the app. Never a deleted item, also not in admin mode. Null: only a
   * search of the app itself finds the items.
   */
  readonly loadVisibleIds:
    | ((
        context: ApplicationContext,
        actor: Actor,
        filter: VisibleContentFilter,
      ) => Promise<string[]>)
    | null;
  /**
   * True when each actor sees all items or none. Then the request to the
   * search engine contains the type instead of all ids.
   */
  readonly isAllOrNothing: boolean;
  /** Whether the actor can open the pages of the items that the actor sees */
  readonly canOpenPages: (actor: Actor) => boolean;
}

export const toIds = (rows: readonly { readonly id: string }[]) =>
  rows.map((row) => row.id);

export const withoutEmptyTexts = (
  texts: readonly (string | null | undefined)[],
): string[] =>
  texts.filter(
    (text): text is string => typeof text === "string" && text !== "",
  );
