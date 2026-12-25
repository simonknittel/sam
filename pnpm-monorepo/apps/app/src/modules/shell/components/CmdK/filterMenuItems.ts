import { defaultFilter } from "cmdk";

export interface FilterableMenuItem {
  readonly label: string;
  readonly keywords?: readonly string[];
}

/**
 * A lower score has the letters of the text at more than one place inside of
 * the words. Such an entry fits by chance, and moves the hits of the search
 * down.
 */
const MINIMUM_SCORE = 0.05;

/** The entries that match the text, the best match first */
export const filterMenuItems = <Item extends FilterableMenuItem>(
  items: readonly Item[],
  text: string,
): readonly Item[] => {
  const query = text.trim();
  if (query === "") return items;

  return items
    .map((item) => ({
      item,
      score: defaultFilter(item.label, query, [...(item.keywords ?? [])]),
    }))
    .filter(({ score }) => score >= MINIMUM_SCORE)
    .toSorted((first, second) => second.score - first.score)
    .map(({ item }) => item);
};
