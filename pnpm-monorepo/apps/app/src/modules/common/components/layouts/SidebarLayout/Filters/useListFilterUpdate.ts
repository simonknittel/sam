"use client";

import { cursorPaginationParsers } from "@/modules/common/CursorPagination/cursorPaginationParsers";
import type {
  ChoiceFilterField,
  FilterChoice,
  ListFilterField,
} from "@/modules/common/utils/listFilters";
import { useTopLoader } from "nextjs-toploader";
import { parseAsStringLiteral, useQueryStates } from "nuqs";
import { useEffect } from "react";
import { useFilterTransition } from "../FilterTransition";

/**
 * The URL options of a sidebar filter and the reset of the pagination. Each
 * change renders the list on the server again, and the top loader shows it.
 */
export const useListFilterUpdate = (filter: ListFilterField) => {
  const [isLoading, startTransition] = useFilterTransition();

  const [, setPagination] = useQueryStates(cursorPaginationParsers, {
    shallow: false,
    startTransition,
  });

  const loader = useTopLoader();

  useEffect(() => {
    if (isLoading) loader.start();
  }, [loader, isLoading]);

  return {
    options: { shallow: false, startTransition },
    /** In the same tick as the value: nuqs gives both changes one URL update */
    resetPagination: () => {
      if (filter.resetsPagination)
        void setPagination({ cursor: null, direction: null });
    },
  };
};

/**
 * Like the loader of the list: a value of the URL that is not a choice gives
 * the default
 */
export const parseChoice = <Value extends string>(
  filter: ChoiceFilterField<Value>,
  choices: readonly FilterChoice<Value>[],
) =>
  parseAsStringLiteral(choices.map((choice) => choice.value)).withDefault(
    filter.defaultValue,
  );
