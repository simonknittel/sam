import { sortAscWithAndNullLast, sortDescAndNullLast } from "./sorting";

export type Comparator<Item> = (first: Item, second: Item) => number;

/** The comparator of each choice of a sort filter */
export type SortComparators<Item, Sort extends string> = Readonly<
  Record<Sort, Comparator<Item>>
>;

type SortValue = string | number | Date | null | undefined;

export enum SortOrder {
  Ascending = "ascending",
  Descending = "descending",
}

/**
 * Missing values come last in both orders. The tie breakers decide, one after
 * the other, between items with the same value.
 */
export const compareBy =
  <Item>(
    getValue: (item: Item) => SortValue,
    order: SortOrder,
    ...tieBreakers: readonly Comparator<Item>[]
  ): Comparator<Item> =>
  (first, second) => {
    const compareValues =
      order === SortOrder.Ascending
        ? sortAscWithAndNullLast
        : sortDescAndNullLast;

    let result = compareValues(getValue(first), getValue(second));
    for (const tieBreaker of tieBreakers) {
      if (result !== 0) break;
      result = tieBreaker(first, second);
    }

    return result;
  };

interface Search<Item> {
  /** The search text of the URL. Without text, all items match. */
  readonly query: string | null;
  /** An item matches if one of its texts contains the search text */
  readonly getTexts: (item: Item) => readonly (string | null | undefined)[];
}

interface Options<Item> {
  readonly search?: Search<Item>;
  /** The other filters of the list */
  readonly filter?: (item: Item) => boolean;
  /** Without a comparator, the items keep their order */
  readonly compare?: Comparator<Item>;
}

/**
 * Search, filter and sort of a list that the server loads completely. The
 * search ignores the case and the spaces around the search text.
 */
export const searchAndSortList = <Item>(
  items: readonly Item[],
  { search, filter, compare }: Options<Item>,
): Item[] => {
  const query = search?.query?.trim().toLocaleLowerCase() ?? "";

  const matchingItems = items.filter(
    (item) =>
      (!search ||
        query === "" ||
        search
          .getTexts(item)
          .some((text) => text?.toLocaleLowerCase().includes(query))) &&
      (!filter || filter(item)),
  );

  return compare ? matchingItems.toSorted(compare) : matchingItems;
};
