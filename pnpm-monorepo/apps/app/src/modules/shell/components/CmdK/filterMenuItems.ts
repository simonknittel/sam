import { defaultFilter } from "cmdk";

export interface FilterableMenuItem {
  readonly label: string;
  readonly keywords?: readonly string[];
}

/**
 * The entries that contain each word of the text, the best match first. The
 * filter of cmdk alone also finds entries that only have the letters of the
 * text somewhere ("kai" finds "Karriere"). Such an entry would be above the
 * hits of the search, and Enter would open it.
 */
export const filterMenuItems = <Item extends FilterableMenuItem>(
  items: readonly Item[],
  text: string,
): readonly Item[] => {
  const query = text.trim().toLowerCase();
  if (query === "") return items;

  const words = query.split(/\s+/);

  return items
    .filter(({ label, keywords = [] }) => {
      const texts = [label, ...keywords].map((value) => value.toLowerCase());

      return words.every((word) => texts.some((value) => value.includes(word)));
    })
    .map((item) => ({
      item,
      score: defaultFilter(item.label, query, [...(item.keywords ?? [])]),
    }))
    .toSorted((first, second) => second.score - first.score)
    .map(({ item }) => item);
};
